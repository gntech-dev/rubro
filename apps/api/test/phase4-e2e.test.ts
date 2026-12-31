import { Phase4StoreService } from '../src/modules/store/phase4-store.service';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';

describe('@rubro/api Phase 4 HR & Payroll end-to-end flow', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
      logger: false,
    });
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('runs employees -> novelty -> payroll run -> PDF payslip -> ACH/SUIR+/DGT-3/DGT-4 -> Law 16-92 calculators', async () => {
    const companyId = 'cmp-p4';

    // 1. Reject invalid Cedula
    const badEmp = await app.inject({
      method: 'POST',
      url: '/v1/hr/employees',
      payload: {
        companyId,
        firstName: 'Bad',
        lastName: 'User',
        cedula: '402-2028973-4',
        position: 'Tester',
        hireDate: '2025-01-10',
        monthlySalaryDop: '30000.00',
      },
    });
    expect(badEmp.statusCode).toBe(400);

    // 2. Create two valid employees
    const emp1Res = await app.inject({
      method: 'POST',
      url: '/v1/hr/employees',
      payload: {
        companyId,
        firstName: 'Ana',
        lastName: 'Pérez',
        cedula: '402-2028973-6',
        nss: '112233445',
        position: 'Contadora Senior',
        department: 'Finanzas',
        hireDate: '2024-01-15',
        monthlySalaryDop: '50000.00',
        payFrequency: 'MONTHLY',
        bankName: 'Banco Popular',
        bankAccountNumber: '789012345',
        bankAccountType: 'SAVINGS',
      },
    });
    expect(emp1Res.statusCode).toBe(201);
    const emp1 = emp1Res.json();

    const emp2Res = await app.inject({
      method: 'POST',
      url: '/v1/hr/employees',
      payload: {
        companyId,
        firstName: 'Carlos',
        lastName: 'Mejía',
        cedula: '001-1823759-3',
        nss: '998877665',
        position: 'Desarrollador',
        department: 'Tecnología',
        hireDate: '2025-06-01',
        monthlySalaryDop: '80000.00',
        payFrequency: 'MONTHLY',
        bankName: 'Banco BHD',
        bankAccountNumber: '554433221',
        bankAccountType: 'CHECKING',
      },
    });
    expect(emp2Res.statusCode).toBe(201);
    const emp2 = emp2Res.json();

    // 3. Salary change (generates DGT-4 event) and overtime novelty
    const updRes = await app.inject({
      method: 'PATCH',
      url: `/v1/hr/employees/${emp1.id}`,
      payload: {
        monthlySalaryDop: '55000.00',
        effectiveDate: '2026-06-01',
        notes: 'Promoción anual',
      },
    });
    expect(updRes.statusCode).toBe(200);

    const novRes = await app.inject({
      method: 'POST',
      url: '/v1/hr/novelties',
      payload: {
        companyId,
        employeeId: emp1.id,
        periodLabel: '2026-06',
        noveltyType: 'OVERTIME',
        amount: '5000.00',
        description: 'Cierre fiscal',
      },
    });
    expect(novRes.statusCode).toBe(201);

    // 4. Execute monthly payroll run
    const runRes = await app.inject({
      method: 'POST',
      url: '/v1/hr/payroll-runs',
      payload: {
        companyId,
        periodLabel: '2026-06',
        periodStart: '2026-06-01',
        periodEnd: '2026-06-30',
        frequency: 'MONTHLY',
        payDate: '2026-06-30',
      },
    });
    expect(runRes.statusCode).toBe(201);
    const run = runRes.json();
    expect(run.employeeCount).toBe(2);
    expect(run.grossTotalDop).toBe('140000.0000'); // (55000+5000) + 80000
    expect(Number(run.employeeTssTotalDop)).toBeGreaterThan(0);
    expect(Number(run.employerTssTotalDop)).toBeGreaterThan(0);
    expect(Number(run.isrTotalDop)).toBeGreaterThan(0);
    expect(Number(run.netTotalDop)).toBeGreaterThan(0);

    // 5. Download payslip PDF
    const pdfRes = await app.inject({
      method: 'GET',
      url: `/v1/hr/payroll-runs/${run.id}/payslips/${emp1.id}/pdf`,
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.rawPayload.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // 6. Export ACH CSV & SUIR+ TSS
    const achRes = await app.inject({
      method: 'GET',
      url: `/v1/hr/payroll-runs/${run.id}/ach`,
    });
    expect(achRes.statusCode).toBe(200);
    expect(achRes.json().recordCount).toBe(2);
    expect(achRes.json().csvContent).toContain('Banco Popular');

    const first = app.get(Phase4StoreService).payrollRuns.get(run.id)!.lines[0]!;
    const original = first.bankAccountNumber;
    first.bankAccountNumber = undefined;
    const missing = await app.inject({ method: 'GET', url: `/v1/hr/payroll-runs/${run.id}/ach` });
    expect(missing.statusCode).toBe(400);
    first.bankAccountNumber = original;

    const suirRes = await app.inject({
      method: 'GET',
      url: `/v1/hr/payroll-runs/${run.id}/suir-plus?fileType=AM`,
    });
    expect(suirRes.statusCode).toBe(200);
    expect(suirRes.json().headerLine).toContain('E|AM|');
    expect(suirRes.json().recordCount).toBe(2);

    // 7. Export DGT-3 & DGT-4
    const dgt3Res = await app.inject({
      method: 'GET',
      url: `/v1/hr/reports/dgt3?companyId=${companyId}&year=2026`,
    });
    expect(dgt3Res.statusCode).toBe(200);
    expect(dgt3Res.json().recordCount).toBe(2);

    const dgt4Res = await app.inject({
      method: 'GET',
      url: `/v1/hr/reports/dgt4?companyId=${companyId}&period=202606`,
    });
    expect(dgt4Res.statusCode).toBe(200);
    expect(dgt4Res.json().csvContent).toContain('CAMBIO_SALARIO');

    // 8. Law 16-92 Calculators
    const xmas = (
      await app.inject({
        method: 'POST',
        url: '/v1/hr/calculators/christmas-bonus',
        payload: { totalOrdinaryEarningsInYear: '600000.00', asOfDate: '2026-12-01' },
      })
    ).json();
    expect(xmas.grossAmountDop).toBe('50000.00');

    const vac = (
      await app.inject({
        method: 'POST',
        url: '/v1/hr/calculators/vacation',
        payload: { monthlySalaryDop: '47660.00', yearsOfService: 6 },
      })
    ).json();
    expect(vac.statutoryDays).toBe(18);
    expect(vac.vacationPayDop).toBe('36000.00');

    const bonus = (
      await app.inject({
        method: 'POST',
        url: '/v1/hr/calculators/profit-sharing',
        payload: { monthlySalaryDop: '47660.00', yearsOfService: 2 },
      })
    ).json();
    expect(bonus.maxDays).toBe(45);
    expect(bonus.infotepEmployeeWithholdingDop).toBe('450.00');

    const sev = (
      await app.inject({
        method: 'POST',
        url: '/v1/hr/calculators/severance',
        payload: {
          monthlySalaryDop: '47660.00',
          yearsOfService: 2,
          monthsRemainder: 6,
          unusedVacationDays: 14,
          monthsWorkedInCurrentYearForChristmas: 6,
        },
      })
    ).json();
    expect(sev.noticeDays).toBe(28);
    expect(sev.severanceDays).toBe(55); // 2*21 + 13
    expect(Number(sev.totalPayableDop)).toBeGreaterThan(0);
    expect(emp2.id).toBeDefined();
  });
});
