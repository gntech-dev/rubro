import { Money } from '@rubro/core-domain';
import { describe, expect, it } from 'vitest';
import {
  calculateProfitSharingBonus,
  calculateVacationPay,
  generateAchPayrollDisbursement,
  generateDgt3Report,
  generateDgt4Report,
  generateSuirPlusTssFile,
} from '../src/index.js';

describe('@rubro/locale-do payroll exports & extra Law 16-92 calculators', () => {
  it('calculates statutory vacation pay (14 days vs 18 days)', () => {
    const under5 = calculateVacationPay({
      monthlySalary: Money.from('47660.00', 'DOP'),
      yearsOfService: 2,
    });
    expect(under5.statutoryDays).toBe(14);
    expect(under5.dailySalary.toFixed(2)).toBe('2000.00');
    expect(under5.vacationPay.toFixed(2)).toBe('28000.00');

    const over5 = calculateVacationPay({
      monthlySalary: Money.from('47660.00', 'DOP'),
      yearsOfService: 6,
    });
    expect(over5.statutoryDays).toBe(18);
    expect(over5.vacationPay.toFixed(2)).toBe('36000.00');
  });

  it('calculates profit sharing bonus (Art. 223) with 0.50% INFOTEP withholding', () => {
    const junior = calculateProfitSharingBonus({
      monthlySalary: Money.from('47660.00', 'DOP'),
      yearsOfService: 1,
    });
    expect(junior.maxDays).toBe(45);
    expect(junior.grossBonus.toFixed(2)).toBe('90000.00');
    expect(junior.infotepEmployeeWithholding.toFixed(2)).toBe('450.00');
    expect(junior.netBonus.toFixed(2)).toBe('89550.00');

    const senior = calculateProfitSharingBonus({
      monthlySalary: Money.from('47660.00', 'DOP'),
      yearsOfService: 4,
    });
    expect(senior.maxDays).toBe(60);
    expect(senior.grossBonus.toFixed(2)).toBe('120000.00');
  });

  it('generates SUIR+ AM/NM, ACH CSV, DGT-3, and DGT-4 outputs', () => {
    const suir = generateSuirPlusTssFile({
      companyTaxId: '130-12345-6',
      periodYYYYMM: '202606',
      fileType: 'AM',
      entries: [
        {
          cedula: '402-1234567-8',
          nss: '123456789',
          noveltyCode: '01',
          contributableSalaryDop: '50000.00',
          employeeAfpDop: '1435.00',
          employeeSfsDop: '1520.00',
          employerAfpDop: '3550.00',
          employerSfsDop: '3545.00',
          employerSrlDop: '550.00',
          employerInfotepDop: '500.00',
          isrWithheldDop: '1850.00',
        },
      ],
    });
    expect(suir.headerLine).toBe('E|AM|130123456|202606');
    expect(suir.detailLines[0]).toContain('D|40212345678|123456789|01|50000.00');
    expect(suir.totals.totalTssDop).toBe('11100.00');
    expect(suir.summaryLine).toBe('S|1|50000.00|11100.00|1850.00');

    const ach = generateAchPayrollDisbursement({
      companyTaxId: '130123456',
      companyName: 'Rubro Demo SRL',
      executionDate: '2026-06-30',
      batchReference: 'NOM-202606',
      entries: [
        {
          bankName: 'Banco Popular',
          accountNumber: '789012345',
          accountType: 'SAVINGS',
          cedula: '40212345678',
          employeeName: 'Ana Pérez',
          amountDop: '45195.00',
          concept: 'Nómina Junio 2026',
        },
      ],
    });
    expect(ach.recordCount).toBe(1);
    expect(ach.totalAmountDop).toBe('45195.00');
    expect(ach.csvContent).toContain('Banco Popular,789012345,CA,40212345678');

    const dgt3 = generateDgt3Report({
      companyTaxId: '130123456',
      companyName: 'Rubro Demo SRL',
      year: 2026,
      employees: [
        {
          cedula: '40212345678',
          fullName: 'Ana Pérez',
          position: 'Contadora',
          hireDate: '2024-01-15',
          monthlySalaryDop: '50000.00',
          status: 'ACTIVE',
        },
      ],
    });
    expect(dgt3.form).toBe('DGT-3');
    expect(dgt3.csvContent).toContain('130123456,2026,40212345678');

    const dgt4 = generateDgt4Report({
      companyTaxId: '130123456',
      companyName: 'Rubro Demo SRL',
      periodYYYYMM: '202606',
      changes: [
        {
          cedula: '40212345678',
          fullName: 'Ana Pérez',
          eventType: 'SALARY_CHANGE',
          effectiveDate: '2026-06-01',
          previousSalaryDop: '45000.00',
          newSalaryDop: '50000.00',
        },
      ],
    });
    expect(dgt4.form).toBe('DGT-4');
    expect(dgt4.csvContent).toContain('CAMBIO_SALARIO,2026-06-01,45000.00,50000.00');
  });
});
