import { PayrollConflict } from '@rubro/database';
import { ConflictException } from '@nestjs/common';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Money } from '@rubro/core-domain';
import {
  DominicanPayrollEngine,
  calculateChristmasBonus,
  calculateProfitSharingBonus,
  calculateVacationPay,
  generateAchPayrollDisbursement,
  generateDgt3Report,
  generateDgt4Report,
  generateSuirPlusTssFile,
  validateDominicanTaxId,
} from '@rubro/locale-do';
import {
  christmasBonusCalcSchema,
  createEmployeeSchema,
  createPayrollNoveltySchema,
  profitSharingCalcSchema,
  runPayrollSchema,
  severanceCalcSchema,
  updateEmployeeSchema,
  vacationCalcSchema,
} from '@rubro/shared';
import Decimal from 'decimal.js';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import {
  Phase4StoreService,
  type EmployeeRecord, type EmployeeLaborEventRecord,
  type PayrollNoveltyRecord,
  type PayrollRunLineRecord,
  type PayrollRunRecord,
} from '../store/phase4-store.service';
import { PayslipPdfService } from './payslip-pdf.service';

const EARNING_NOVELTY_TYPES = new Set(['BONUS', 'OVERTIME', 'COMMISSION', 'VACATION', 'OTHER_EARNING']);

@Injectable()
export class HrPayrollService {
  private readonly engine = new DominicanPayrollEngine();

  constructor(
    @Inject(Phase4StoreService)
    private readonly store: Phase4StoreService,
    @Inject(PayslipPdfService)
    private readonly payslipPdf: PayslipPdfService,
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
  ) {}

  async createEmployee(rawBody: unknown): Promise<EmployeeRecord> {
    const parsed = createEmployeeSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de empleado inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const taxValidation = validateDominicanTaxId(data.cedula);
    if (!taxValidation.valid || taxValidation.kind !== 'CEDULA' || !taxValidation.normalized) {
      throw new BadRequestException(
        `La cédula "${data.cedula}" no es válida según el algoritmo JCE (11 dígitos).`,
      );
    }

    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const dup = await repos.employees.findByCedula(companyId, taxValidation.normalized);
      if (dup) {
        throw new BadRequestException(
          `Ya existe un empleado con cédula ${taxValidation.normalized} en esta empresa.`,
        );
      }
      const row = await repos.employees.create({
        companyId,
        firstName: data.firstName,
        lastName: data.lastName,
        cedula: taxValidation.normalized,
        nss: data.nss ?? null,
        email: data.email ?? null,
        phone: data.phone ?? null,
        position: data.position,
        department: data.department,
        hireDate: data.hireDate.slice(0, 10),
        status: 'ACTIVE',
        monthlySalaryDop: new Decimal(data.monthlySalaryDop).toFixed(4),
        payFrequency: data.payFrequency,
        afpProvider: data.afpProvider ?? null,
        arsProvider: data.arsProvider ?? null,
        bankName: data.bankName ?? null,
        bankAccountNumber: data.bankAccountNumber ?? null,
        bankAccountType: data.bankAccountType,
        dependentsCount: data.dependentsCount,
        riskRatePercent: new Decimal(data.riskRatePercent ?? '1.10').toFixed(4),
      });
      const record = this.mapEmployeeRow(row);
      return record;
    }

    const duplicate = Array.from(this.store.employees.values()).find(
      (e) => e.companyId === data.companyId && e.cedula === taxValidation.normalized,
    );
    if (duplicate) {
      throw new BadRequestException(
        `Ya existe un empleado con cédula ${taxValidation.normalized} en esta empresa.`,
      );
    }

    const now = new Date().toISOString();
    const record: EmployeeRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      firstName: data.firstName,
      lastName: data.lastName,
      cedula: taxValidation.normalized,
      nss: data.nss,
      email: data.email,
      phone: data.phone,
      position: data.position,
      department: data.department,
      hireDate: data.hireDate.slice(0, 10),
      status: 'ACTIVE',
      monthlySalaryDop: new Decimal(data.monthlySalaryDop).toFixed(4),
      payFrequency: data.payFrequency,
      afpProvider: data.afpProvider,
      arsProvider: data.arsProvider,
      bankName: data.bankName,
      bankAccountNumber: data.bankAccountNumber,
      bankAccountType: data.bankAccountType,
      dependentsCount: data.dependentsCount,
      riskRatePercent: new Decimal(data.riskRatePercent ?? '1.10').toFixed(4),
      createdAt: now,
      updatedAt: now,
    };

    this.store.employees.set(record.id, record);
    this.store.laborEvents.push({
      id: randomUUID(),
      companyId: record.companyId,
      employeeId: record.id,
      cedula: record.cedula,
      fullName: `${record.firstName} ${record.lastName}`,
      eventType: 'HIRE',
      effectiveDate: record.hireDate,
      newSalaryDop: record.monthlySalaryDop,
      notes: 'Ingreso registrado para DGT-4',
      createdAt: now,
    });

    return record;
  }

  async listEmployees(companyId?: string): Promise<EmployeeRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.employees.listByCompany(resolvedCompanyId);
      return rows.map(row => this.mapEmployeeRow(row));
    }

    const all = Array.from(this.store.employees.values());
    return companyId ? all.filter((e) => e.companyId === companyId) : all;
  }

  private mapEmployeeRow(row: {
    id: string;
    companyId: string;
    firstName: string;
    lastName: string;
    cedula: string;
    nss: string | null;
    email: string | null;
    phone: string | null;
    position: string;
    department: string;
    hireDate: string;
    terminationDate: string | null;
    status: EmployeeRecord['status'];
    monthlySalaryDop: string;
    payFrequency: EmployeeRecord['payFrequency'];
    afpProvider: string | null;
    arsProvider: string | null;
    bankName: string | null;
    bankAccountNumber: string | null;
    bankAccountType: string;
    dependentsCount: number;
    riskRatePercent: string;
    createdAt: Date;
    updatedAt: Date;
  }): EmployeeRecord {
    return {
      id: row.id,
      companyId: row.companyId,
      firstName: row.firstName,
      lastName: row.lastName,
      cedula: row.cedula,
      nss: row.nss ?? undefined,
      email: row.email ?? undefined,
      phone: row.phone ?? undefined,
      position: row.position,
      department: row.department,
      hireDate: row.hireDate,
      terminationDate: row.terminationDate ?? undefined,
      status: row.status,
      monthlySalaryDop: new Decimal(row.monthlySalaryDop).toFixed(4),
      payFrequency: row.payFrequency,
      afpProvider: row.afpProvider ?? undefined,
      arsProvider: row.arsProvider ?? undefined,
      bankName: row.bankName ?? undefined,
      bankAccountNumber: row.bankAccountNumber ?? undefined,
      bankAccountType: (row.bankAccountType as EmployeeRecord['bankAccountType']) ?? 'SAVINGS',
      dependentsCount: row.dependentsCount,
      riskRatePercent: new Decimal(row.riskRatePercent).toFixed(4),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async updateEmployee(employeeId: string, rawBody: unknown): Promise<EmployeeRecord> {
    const parsed = updateEmployeeSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Actualización de empleado inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId();
      const row = await repos.employees.change(companyId, employeeId, current => {
        const events: EmployeeLaborEventRecord[] = [];
        const updated = this.applyChanges(this.mapEmployeeRow(current), data, events);
        const { effectiveDate, notes, terminationDate, ...patch } = data;
        return {
          patch: { ...patch, terminationDate: updated.status === 'TERMINATED' ? updated.terminationDate : null },
          events: events.map(({ cedula, fullName, createdAt, ...event }) => event),
        };
      });
      if (!row) throw new NotFoundException('Empleado no encontrado.');
      const result = this.mapEmployeeRow(row);
      return result;
    }
    const employee = this.store.employees.get(employeeId);
    if (!employee) throw new NotFoundException('Empleado no encontrado.');
    return this.applyChanges(employee, data, this.store.laborEvents);
  }

  private applyChanges(employee: EmployeeRecord, data: ReturnType<typeof updateEmployeeSchema.parse>, events: EmployeeLaborEventRecord[]) {
    const now = new Date().toISOString();
    const effectiveDate = (data.effectiveDate ?? now).slice(0, 10);

    if (data.monthlySalaryDop && new Decimal(data.monthlySalaryDop).toFixed(4) !== employee.monthlySalaryDop) {
      const previousSalaryDop = employee.monthlySalaryDop;
      const newSalaryDop = new Decimal(data.monthlySalaryDop).toFixed(4);
      employee.monthlySalaryDop = newSalaryDop;
      events.push({
        id: randomUUID(),
        companyId: employee.companyId,
        employeeId: employee.id,
        cedula: employee.cedula,
        fullName: `${employee.firstName} ${employee.lastName}`,
        eventType: 'SALARY_CHANGE',
        effectiveDate,
        previousSalaryDop,
        newSalaryDop,
        notes: data.notes ?? 'Ajuste salarial',
        createdAt: now,
      });
    }

    if (data.position !== undefined) employee.position = data.position;
    if (data.department !== undefined) employee.department = data.department;
    if (data.payFrequency !== undefined) employee.payFrequency = data.payFrequency;
    if (data.afpProvider !== undefined) employee.afpProvider = data.afpProvider;
    if (data.arsProvider !== undefined) employee.arsProvider = data.arsProvider;
    if (data.bankName !== undefined) employee.bankName = data.bankName;
    if (data.bankAccountNumber !== undefined) employee.bankAccountNumber = data.bankAccountNumber;
    if (data.bankAccountType !== undefined) employee.bankAccountType = data.bankAccountType;
    if (data.dependentsCount !== undefined) employee.dependentsCount = data.dependentsCount;

    if (data.status === 'TERMINATED' && employee.status !== 'TERMINATED') {
      employee.status = 'TERMINATED';
      employee.terminationDate = (data.terminationDate ?? effectiveDate).slice(0, 10);
      events.push({
        id: randomUUID(),
        companyId: employee.companyId,
        employeeId: employee.id,
        cedula: employee.cedula,
        fullName: `${employee.firstName} ${employee.lastName}`,
        eventType: 'TERMINATION',
        effectiveDate: employee.terminationDate,
        previousSalaryDop: employee.monthlySalaryDop,
        notes: data.notes ?? 'Salida registrada para DGT-4',
        createdAt: now,
      });
    } else if (data.status !== undefined) {
      employee.status = data.status;
    }

    employee.updatedAt = now;
    return employee;
  }

  async addNovelty(rawBody: unknown): Promise<PayrollNoveltyRecord> {
    const parsed = createPayrollNoveltySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Novedad de nómina inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const row = await repos.payroll.add({ ...data, companyId });
      if (!row) throw new NotFoundException('Empleado no encontrado en la empresa.');
      return { ...row, description: row.description ?? undefined, createdAt: row.createdAt.toISOString() };
    }
    const employee = this.store.employees.get(data.employeeId);
    if (!employee || employee.companyId !== data.companyId) {
      throw new NotFoundException('Empleado no encontrado en la empresa.');
    }

    const record: PayrollNoveltyRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      employeeId: data.employeeId,
      periodLabel: data.periodLabel,
      noveltyType: data.noveltyType,
      amount: new Decimal(data.amount).toFixed(4),
      description: data.description,
      appliedInRun: false,
      createdAt: new Date().toISOString(),
    };

    this.store.novelties.set(record.id, record);
    return record;
  }

  async runPayroll(rawBody: unknown): Promise<PayrollRunRecord> {
    const parsed = runPayrollSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Parámetros de nómina inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      try {
        return await repos.payroll.approve(companyId, data.periodLabel, (staff, pending, number) =>
          this.calculateRun({ ...data, companyId }, staff.map(row => this.mapEmployeeRow(row)),
            pending.map(row => ({ ...row, description: row.description ?? undefined, createdAt: row.createdAt.toISOString() })), number));
      } catch (error) {
        if (error instanceof PayrollConflict) throw new ConflictException(error.message);
        throw error;
      }
    }
    const result = this.calculateRun(data, [...this.store.employees.values()], [...this.store.novelties.values()]);
    this.store.payrollRuns.set(result.id, result);
    return result;
  }

  private calculateRun(data: ReturnType<typeof runPayrollSchema.parse>, staff: EmployeeRecord[],
    pending: PayrollNoveltyRecord[], number?: string): PayrollRunRecord {
    const eligibleEmployees = staff.filter((emp) => {
      if (emp.companyId !== data.companyId || emp.status !== 'ACTIVE') return false;
      if (data.employeeIds && data.employeeIds.length > 0) {
        return data.employeeIds.includes(emp.id);
      }
      return emp.payFrequency === data.frequency;
    });

    if (eligibleEmployees.length === 0) {
      throw new BadRequestException('No hay empleados activos elegibles para esta nómina.');
    }

    const asOfDate = new Date(`${data.payDate.slice(0, 10)}T12:00:00Z`);
    const lines: PayrollRunLineRecord[] = [];
    let grossTotal = new Decimal(0);
    let employeeTssTotal = new Decimal(0);
    let employerTssTotal = new Decimal(0);
    let isrTotal = new Decimal(0);
    let otherDeductionsTotal = new Decimal(0);
    let netTotal = new Decimal(0);
    let totalEmployerCost = new Decimal(0);

    for (const emp of eligibleEmployees) {
      const empNovelties = pending.filter(
        (n) =>
          n.companyId === data.companyId &&
          n.employeeId === emp.id &&
          n.periodLabel === data.periodLabel &&
          !n.appliedInRun,
      );

      let extraEarnings = new Decimal(0);
      let otherDeductions = new Decimal(0);
      for (const n of empNovelties) {
        if (EARNING_NOVELTY_TYPES.has(n.noveltyType)) {
          extraEarnings = extraEarnings.plus(n.amount);
        } else {
          otherDeductions = otherDeductions.plus(n.amount);
        }
        n.appliedInRun = true;
      }

      const periodBaseSalary =
        data.frequency === 'BIWEEKLY'
          ? Money.from(emp.monthlySalaryDop, 'DOP').divide(2).round(2)
          : Money.from(emp.monthlySalaryDop, 'DOP').round(2);

      const calc = this.engine.calculatePayroll({
        employeeId: emp.id,
        grossSalary: periodBaseSalary,
        otherTaxableEarnings: Money.from(extraEarnings, 'DOP').round(2),
        frequency: data.frequency,
        riskRatePercent: emp.riskRatePercent,
        asOfDate,
      });

      const finalNetPay = calc.netPay.subtract(Money.from(otherDeductions, 'DOP')).round(2);

      grossTotal = grossTotal.plus(calc.grossTotal.toFixed(2));
      employeeTssTotal = employeeTssTotal.plus(calc.employeeSocialSecurity.total.toFixed(2));
      employerTssTotal = employerTssTotal.plus(calc.employerSocialSecurity.total.toFixed(2));
      isrTotal = isrTotal.plus(calc.incomeTaxWithheld.toFixed(2));
      otherDeductionsTotal = otherDeductionsTotal.plus(otherDeductions);
      netTotal = netTotal.plus(finalNetPay.toFixed(2));
      totalEmployerCost = totalEmployerCost.plus(calc.totalEmployerCost.toFixed(2));

      lines.push({
        employeeId: emp.id,
        employeeName: `${emp.firstName} ${emp.lastName}`,
        cedula: emp.cedula,
        nss: emp.nss,
        position: emp.position,
        bankName: emp.bankName,
        bankAccountNumber: emp.bankAccountNumber,
        bankAccountType: emp.bankAccountType,
        baseSalaryDop: periodBaseSalary.toFixed(4),
        extraEarningsDop: extraEarnings.toFixed(4),
        grossTotalDop: calc.grossTotal.toFixed(4),
        employeeAfpDop: calc.employeeSocialSecurity.pension.toFixed(4),
        employeeSfsDop: calc.employeeSocialSecurity.health.toFixed(4),
        isrWithheldDop: calc.incomeTaxWithheld.toFixed(4),
        otherDeductionsDop: otherDeductions.toFixed(4),
        employerAfpDop: calc.employerSocialSecurity.pension.toFixed(4),
        employerSfsDop: calc.employerSocialSecurity.health.toFixed(4),
        employerSrlDop: calc.employerSocialSecurity.occupationalRisk.toFixed(4),
        employerInfotepDop: calc.employerSocialSecurity.trainingContribution.toFixed(4),
        netPayDop: finalNetPay.toFixed(4),
        totalEmployerCostDop: calc.totalEmployerCost.toFixed(4),
      });
    }

    const record: PayrollRunRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      runNumber: number ?? this.store.nextRunNumber(),
      periodLabel: data.periodLabel,
      periodStart: data.periodStart.slice(0, 10),
      periodEnd: data.periodEnd.slice(0, 10),
      payDate: data.payDate.slice(0, 10),
      frequency: data.frequency,
      status: 'APPROVED',
      employeeCount: lines.length,
      grossTotalDop: grossTotal.toFixed(4),
      employeeTssTotalDop: employeeTssTotal.toFixed(4),
      employerTssTotalDop: employerTssTotal.toFixed(4),
      isrTotalDop: isrTotal.toFixed(4),
      otherDeductionsTotalDop: otherDeductionsTotal.toFixed(4),
      netTotalDop: netTotal.toFixed(4),
      totalEmployerCostDop: totalEmployerCost.toFixed(4),
      lines,
      createdAt: new Date().toISOString(),
    };


    return record;
  }

  async listPayrollRuns(companyId?: string, id?: string): Promise<PayrollRunRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      try {
        return await repos.payroll.list(await this.database.resolveCompanyId(companyId), id);
      } catch (error) {
        if (error instanceof PayrollConflict) throw new ConflictException(error.message);
        throw error;
      }
    }
    const all = Array.from(this.store.payrollRuns.values());
    return companyId ? all.filter((r) => r.companyId === companyId) : all;
  }

  async getPayrollRun(runId: string): Promise<PayrollRunRecord> {
    const run = this.database.repositories ? (await this.listPayrollRuns(undefined, runId))[0] : this.store.payrollRuns.get(runId);
    if (!run || (this.database.scope.getStore() && run.companyId !== this.database.scope.getStore()?.companyId)) {
      throw new NotFoundException(`Corrida de nómina ${runId} no encontrada.`);
    }
    return run;
  }

  async renderPayslipPdf(runId: string, employeeId: string): Promise<Buffer> {
    const run = await this.getPayrollRun(runId);
    const line = run.lines.find((l) => l.employeeId === employeeId);
    if (!line) {
      throw new NotFoundException(`Empleado ${employeeId} no está incluido en la nómina ${run.runNumber}.`);
    }
    return this.payslipPdf.renderPayslipPdf(run, line);
  }

  private async issuer(companyTaxId?: string, companyName?: string) {
    if (!this.database.repositories) {
      return { companyTaxId: companyTaxId ?? process.env.RUBRO_DEFAULT_COMPANY_RNC ?? '130123456',
        companyName: companyName ?? 'Rubro Demo SRL' };
    }
    const company = await this.database.currentCompany();
    const id = validateDominicanTaxId(company.taxId);
    if (!id.valid || !id.normalized || id.normalized === '101000001' || !company.legalName.trim() ||
        /^rubro demo srl$/i.test(company.legalName.trim())) {
      throw new BadRequestException('Configura el RNC o cédula y la razón social de la empresa antes de exportar.');
    }
    return { companyTaxId: id.normalized, companyName: company.legalName };
  }

  async exportAchDisbursement(runId: string, companyTaxId?: string, companyName?: string) {
    const run = await this.getPayrollRun(runId);
    if (run.lines.some(line => !line.bankName?.trim() || !line.bankAccountNumber?.trim() ||
        /^0+$/.test(line.bankAccountNumber.trim()))) {
      throw new BadRequestException('Completa el banco y la cuenta de cada empleado antes de exportar ACH.');
    }
    return generateAchPayrollDisbursement({
      ...await this.issuer(companyTaxId, companyName),
      executionDate: run.payDate,
      batchReference: run.runNumber,
      entries: run.lines.map((line) => ({
        bankName: line.bankName!,
        accountNumber: line.bankAccountNumber!,
        accountType: line.bankAccountType,
        cedula: line.cedula,
        employeeName: line.employeeName,
        amountDop: line.netPayDop,
        concept: `Nómina ${run.periodLabel}`,
      })),
    });
  }

  async exportSuirPlus(runId: string, fileType: 'AM' | 'NM' = 'AM', companyTaxId?: string) {
    const run = await this.getPayrollRun(runId);
    const periodYYYYMM = run.periodLabel.replace('-', '').slice(0, 6);
    return generateSuirPlusTssFile({
      companyTaxId: (await this.issuer(companyTaxId)).companyTaxId,
      periodYYYYMM,
      fileType,
      entries: run.lines.map((line) => ({
        cedula: line.cedula,
        nss: line.nss,
        noveltyCode: '01',
        contributableSalaryDop: line.grossTotalDop,
        employeeAfpDop: line.employeeAfpDop,
        employeeSfsDop: line.employeeSfsDop,
        employerAfpDop: line.employerAfpDop,
        employerSfsDop: line.employerSfsDop,
        employerSrlDop: line.employerSrlDop,
        employerInfotepDop: line.employerInfotepDop,
        isrWithheldDop: line.isrWithheldDop,
      })),
    });
  }

  async exportDgt3(companyId: string, year: number, companyTaxId?: string, companyName?: string) {
    const employees = (await this.listEmployees(companyId)).map((e) => ({
      cedula: e.cedula,
      fullName: `${e.firstName} ${e.lastName}`,
      position: e.position,
      department: e.department,
      hireDate: e.hireDate,
      monthlySalaryDop: e.monthlySalaryDop,
      status: e.status,
    }));

    return generateDgt3Report({
      ...await this.issuer(companyTaxId, companyName),
      year,
      employees,
    });
  }

  async exportDgt4(companyId: string, periodYYYYMM: string, companyTaxId?: string, companyName?: string) {
    const repos = this.database.repositories;
    const resolved = await this.database.resolveCompanyId(companyId);
    const events = repos ? (await repos.employees.history(resolved, periodYYYYMM)).map(({ event, cedula, firstName, lastName }) => ({
      ...event, cedula, fullName: firstName + ' ' + lastName,
      previousSalaryDop: event.previousSalaryDop ?? undefined, newSalaryDop: event.newSalaryDop ?? undefined,
      notes: event.notes ?? undefined,
    })) : this.store.laborEvents;
    const changes = events
      .filter(
        (ev) =>
          ev.companyId === resolved &&
          ev.effectiveDate.slice(0, 7).replace('-', '') === periodYYYYMM,
      )
      .map((ev) => ({
        cedula: ev.cedula,
        fullName: ev.fullName,
        eventType: ev.eventType,
        effectiveDate: ev.effectiveDate,
        previousSalaryDop: ev.previousSalaryDop,
        newSalaryDop: ev.newSalaryDop,
        notes: ev.notes,
      }));

    return generateDgt4Report({
      ...await this.issuer(companyTaxId, companyName),
      periodYYYYMM,
      changes,
    });
  }

  calcChristmasBonus(rawBody: unknown) {
    const parsed = christmasBonusCalcSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Entrada inválida', issues: parsed.error.issues });
    }
    const res = calculateChristmasBonus({
      totalOrdinaryEarningsInYear: Money.from(parsed.data.totalOrdinaryEarningsInYear, 'DOP'),
      asOfDate: parsed.data.asOfDate ? new Date(`${parsed.data.asOfDate}T12:00:00Z`) : new Date(),
    });
    return {
      grossAmountDop: res.grossAmount.toFixed(2),
      taxExemptCapDop: res.taxExemptCap.toFixed(2),
      taxableExcessDop: res.taxableExcess.toFixed(2),
    };
  }

  calcVacation(rawBody: unknown) {
    const parsed = vacationCalcSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Entrada inválida', issues: parsed.error.issues });
    }
    const res = calculateVacationPay({
      monthlySalary: Money.from(parsed.data.monthlySalaryDop, 'DOP'),
      yearsOfService: parsed.data.yearsOfService,
    });
    return {
      statutoryDays: res.statutoryDays,
      dailySalaryDop: res.dailySalary.toFixed(2),
      vacationPayDop: res.vacationPay.toFixed(2),
    };
  }

  calcProfitSharing(rawBody: unknown) {
    const parsed = profitSharingCalcSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Entrada inválida', issues: parsed.error.issues });
    }
    const res = calculateProfitSharingBonus({
      monthlySalary: Money.from(parsed.data.monthlySalaryDop, 'DOP'),
      yearsOfService: parsed.data.yearsOfService,
      companyNetProfitPool: parsed.data.companyNetProfitPoolDop
        ? Money.from(parsed.data.companyNetProfitPoolDop, 'DOP')
        : undefined,
      totalEligiblePayrollWeight: parsed.data.totalEligiblePayrollWeight,
    });
    return {
      maxDays: res.maxDays,
      grossBonusDop: res.grossBonus.toFixed(2),
      infotepEmployeeWithholdingDop: res.infotepEmployeeWithholding.toFixed(2),
      netBonusDop: res.netBonus.toFixed(2),
    };
  }

  calcSeverance(rawBody: unknown) {
    const parsed = severanceCalcSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Entrada inválida', issues: parsed.error.issues });
    }
    const res = this.engine.calculateTermination({
      monthlySalary: Money.from(parsed.data.monthlySalaryDop, 'DOP'),
      yearsOfService: parsed.data.yearsOfService,
      monthsRemainder: parsed.data.monthsRemainder,
      includeNotice: parsed.data.includeNotice,
      includeSeverance: parsed.data.includeSeverance,
      unusedVacationDays: parsed.data.unusedVacationDays,
      monthsWorkedInCurrentYearForChristmas: parsed.data.monthsWorkedInCurrentYearForChristmas,
    });
    return {
      dailySalaryDop: res.dailySalary.toFixed(2),
      noticeDays: res.noticeDays,
      noticeAmountDop: res.noticeAmount.toFixed(2),
      severanceDays: res.severanceDays,
      severanceAmountDop: res.severanceAmount.toFixed(2),
      vacationDays: res.vacationDays,
      vacationAmountDop: res.vacationAmount.toFixed(2),
      christmasBonusAmountDop: res.christmasBonusAmount.toFixed(2),
      totalPayableDop: res.totalPayable.toFixed(2),
    };
  }
}
