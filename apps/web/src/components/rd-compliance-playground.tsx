'use client';

import { Money } from '@rubro/core-domain';
import {
  DominicanPayrollEngine,
  parseFiscalSequence,
  validateDominicanTaxId,
} from '@rubro/locale-do';
import { Badge, Card } from '@rubro/ui';
import { useMemo, useState } from 'react';

const payrollEngine = new DominicanPayrollEngine();

export function RdCompliancePlayground() {
  const [taxIdInput, setTaxIdInput] = useState('1-01-00157-7');
  const [sequenceInput, setSequenceInput] = useState('E310000000001');
  const [salaryInput, setSalaryInput] = useState('45000');

  const taxIdResult = useMemo(() => validateDominicanTaxId(taxIdInput), [taxIdInput]);
  const sequenceResult = useMemo(() => parseFiscalSequence(sequenceInput), [sequenceInput]);

  const payrollResult = useMemo(() => {
    const parsed = Number(salaryInput);
    const safeAmount = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    return payrollEngine.calculatePayroll({
      employeeId: 'sim-1',
      grossSalary: Money.from(safeAmount.toFixed(2), 'DOP'),
      frequency: 'MONTHLY',
      asOfDate: new Date('2026-03-15T12:00:00Z'),
    });
  }, [salaryInput]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card
        title="Validador RNC / Cédula y Comprobantes DGII"
        subtitle="Ejecutado localmente con @rubro/locale-do (Módulo 11, Luhn JCE y e-CF/NCF)."
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="tax-id-input" className="block text-xs font-medium text-slate-700">
              RNC (9 dígitos) o Cédula (11 dígitos)
            </label>
            <input
              id="tax-id-input"
              type="text"
              value={taxIdInput}
              onChange={(e) => setTaxIdInput(e.target.value)}
              placeholder="Ej. 1-01-00157-7 o 402-2028973-6"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <Badge tone={taxIdResult.valid ? 'success' : 'danger'}>
                {taxIdResult.valid ? `Válido (${taxIdResult.kind})` : 'Inválido'}
              </Badge>
              {taxIdResult.formatted && (
                <span className="font-mono text-slate-600">{taxIdResult.formatted}</span>
              )}
              {taxIdResult.reason && <span className="text-rose-700">{taxIdResult.reason}</span>}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <label htmlFor="sequence-input" className="block text-xs font-medium text-slate-700">
              Secuencia Fiscal (e-CF 13 chars o NCF serie B 11 chars)
            </label>
            <input
              id="sequence-input"
              type="text"
              value={sequenceInput}
              onChange={(e) => setSequenceInput(e.target.value)}
              placeholder="Ej. E310000000001 o B0100000042"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-500 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <Badge tone={sequenceResult.valid ? 'info' : 'danger'}>
                {sequenceResult.valid
                  ? `${sequenceResult.isElectronic ? 'e-CF' : 'NCF'} Tipo ${sequenceResult.documentTypeCode}`
                  : 'Formato inválido'}
              </Badge>
              {sequenceResult.normalized && (
                <span className="font-mono text-slate-600">
                  Secuencia #{sequenceResult.sequenceNumber}
                </span>
              )}
              {sequenceResult.reason && (
                <span className="text-rose-700">{sequenceResult.reason}</span>
              )}
            </div>
          </div>
        </div>
      </Card>

      <Card
        title="Simulador de Nómina RD (TSS + INFOTEP + ISR 2026)"
        subtitle="Topes Resolución 01-2025 (SMN RD$23,223.00) y escala DGII vigente."
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="salary-input" className="block text-xs font-medium text-slate-700">
              Salario Bruto Mensual (DOP)
            </label>
            <input
              id="salary-input"
              type="number"
              min="0"
              step="100"
              value={salaryInput}
              onChange={(e) => setSalaryInput(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
            <div>
              <p className="text-slate-500">AFP + SFS Empleado (5.91%)</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {payrollResult.employeeSocialSecurity.total.format()}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Retención ISR Mensual</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {payrollResult.incomeTaxWithheld.format()}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Salario Neto a Pagar</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-emerald-700">
                {payrollResult.netPay.format()}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Carga Patronal (TSS + INFOTEP)</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {payrollResult.employerSocialSecurity.total.format()}
              </p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
