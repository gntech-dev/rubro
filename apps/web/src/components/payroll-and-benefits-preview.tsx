'use client';

import { Money } from '@rubro/core-domain';
import {
  DominicanPayrollEngine,
  calculateChristmasBonus,
  calculateProfitSharingBonus,
  calculateVacationPay,
  generateSuirPlusTssFile,
} from '@rubro/locale-do';
import { Badge, Card } from '@rubro/ui';
import { useMemo, useState } from 'react';

const engine = new DominicanPayrollEngine();

export function PayrollAndBenefitsPreview() {
  const [monthlySalary, setMonthlySalary] = useState('55000');
  const [frequency, setFrequency] = useState<'MONTHLY' | 'BIWEEKLY'>('MONTHLY');
  const [yearsOfService, setYearsOfService] = useState('3');

  const computed = useMemo(() => {
    const salNum = Number(monthlySalary);
    const yearsNum = Math.max(0, Math.floor(Number(yearsOfService) || 0));
    if (!Number.isFinite(salNum) || salNum <= 0) return null;

    const monthlyMoney = Money.from(salNum, 'DOP');
    const periodGross = frequency === 'BIWEEKLY' ? monthlyMoney.divide(2).round(2) : monthlyMoney.round(2);
    const asOfDate = new Date('2026-06-30T12:00:00Z');

    const payroll = engine.calculatePayroll({
      employeeId: 'demo-emp',
      grossSalary: periodGross,
      frequency,
      asOfDate,
    });
    const vacation = calculateVacationPay({ monthlySalary: monthlyMoney, yearsOfService: yearsNum });
    const bonus = calculateProfitSharingBonus({ monthlySalary: monthlyMoney, yearsOfService: yearsNum });
    const xmas = calculateChristmasBonus({
      totalOrdinaryEarningsInYear: monthlyMoney.multiply(12),
      asOfDate,
    });
    const severance = engine.calculateTermination({
      monthlySalary: monthlyMoney,
      yearsOfService: yearsNum,
      monthsRemainder: 0,
      unusedVacationDays: vacation.statutoryDays,
      monthsWorkedInCurrentYearForChristmas: 6,
    });

    const suir = generateSuirPlusTssFile({
      companyTaxId: '130123456',
      periodYYYYMM: '202606',
      fileType: 'AM',
      entries: [
        {
          cedula: '40220289736',
          nss: '112233445',
          noveltyCode: '01',
          contributableSalaryDop: payroll.grossTotal.toFixed(2),
          employeeAfpDop: payroll.employeeSocialSecurity.pension.toFixed(2),
          employeeSfsDop: payroll.employeeSocialSecurity.health.toFixed(2),
          employerAfpDop: payroll.employerSocialSecurity.pension.toFixed(2),
          employerSfsDop: payroll.employerSocialSecurity.health.toFixed(2),
          employerSrlDop: payroll.employerSocialSecurity.occupationalRisk.toFixed(2),
          employerInfotepDop: payroll.employerSocialSecurity.trainingContribution.toFixed(2),
          isrWithheldDop: payroll.incomeTaxWithheld.toFixed(2),
        },
      ],
    });

    return { payroll, vacation, bonus, xmas, severance, suir };
  }, [monthlySalary, frequency, yearsOfService]);

  return (
    <Card
      title="Nómina RD, TSS / SUIR+ y Prestaciones Ley 16-92 (Fase 4)"
      subtitle="Simulador en vivo de AFP, SFS, SRL, INFOTEP, ISR 2026, Regalía Pascual, Vacaciones, Bonificación y Cesantía."
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-3 text-xs">
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Salario Mensual (RD$)</span>
          <input
            type="number"
            step="500"
            value={monthlySalary}
            onChange={(e) => setMonthlySalary(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-800"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Frecuencia de Nómina</span>
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value === 'BIWEEKLY' ? 'BIWEEKLY' : 'MONTHLY')}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800"
          >
            <option value="MONTHLY">Mensual</option>
            <option value="BIWEEKLY">Quincenal</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Antigüedad (años)</span>
          <input
            type="number"
            min="0"
            max="50"
            value={yearsOfService}
            onChange={(e) => setYearsOfService(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-800"
          />
        </label>
      </div>

      {computed && (
        <div className="grid gap-4 lg:grid-cols-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between font-semibold text-slate-800">
              <span>Descuentos Empleado</span>
              <Badge tone="info">{frequency === 'MONTHLY' ? 'Mensual' : 'Quincenal'}</Badge>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Bruto del período</span>
              <span className="font-mono">RD$ {computed.payroll.grossTotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>AFP (2.87%)</span>
              <span className="font-mono">-RD$ {computed.payroll.employeeSocialSecurity.pension.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>SFS (3.04%)</span>
              <span className="font-mono">-RD$ {computed.payroll.employeeSocialSecurity.health.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>ISR Salarial</span>
              <span className="font-mono">-RD$ {computed.payroll.incomeTaxWithheld.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold text-emerald-700">
              <span>Neto a Pagar</span>
              <span className="font-mono">RD$ {computed.payroll.netPay.toFixed(2)}</span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
            <div className="font-semibold text-slate-800">Aportes Patronales</div>
            <div className="flex justify-between text-slate-600">
              <span>AFP Empleador (7.10%)</span>
              <span className="font-mono">RD$ {computed.payroll.employerSocialSecurity.pension.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>SFS Empleador (7.09%)</span>
              <span className="font-mono">RD$ {computed.payroll.employerSocialSecurity.health.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>SRL / IDOPPRIL</span>
              <span className="font-mono">
                RD$ {computed.payroll.employerSocialSecurity.occupationalRisk.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>INFOTEP (1.00%)</span>
              <span className="font-mono">
                RD$ {computed.payroll.employerSocialSecurity.trainingContribution.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900">
              <span>Costo Total Empresa</span>
              <span className="font-mono">RD$ {computed.payroll.totalEmployerCost.toFixed(2)}</span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
            <div className="font-semibold text-slate-800">Prestaciones Ley 16-92</div>
            <div className="flex justify-between text-slate-600">
              <span>Regalía Pascual (Art. 219)</span>
              <span className="font-mono">RD$ {computed.xmas.grossAmount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Vacaciones ({computed.vacation.statutoryDays} días)</span>
              <span className="font-mono">RD$ {computed.vacation.vacationPay.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Bonificación ({computed.bonus.maxDays}d neta)</span>
              <span className="font-mono">RD$ {computed.bonus.netBonus.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Preaviso ({computed.severance.noticeDays}d) + Cesantía ({computed.severance.severanceDays}d)</span>
              <span className="font-mono">
                RD$ {computed.severance.noticeAmount.add(computed.severance.severanceAmount).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900">
              <span>Total Liquidación Est.</span>
              <span className="font-mono">RD$ {computed.severance.totalPayable.toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}

      {computed && (
        <div className="mt-4 rounded-lg bg-slate-900 p-3 text-[11px] text-emerald-300">
          <div className="mb-1 flex items-center justify-between text-slate-300">
            <span className="font-semibold">Vista Previa SUIR+ (TSS Autodeterminación AM)</span>
            <Badge tone="success">Formato oficial</Badge>
          </div>
          <pre className="overflow-x-auto whitespace-pre font-mono">{computed.suir.txtContent}</pre>
        </div>
      )}
    </Card>
  );
}
