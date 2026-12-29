'use client';

import { computeExchangeDifference } from '@rubro/core-domain';
import {
  buildIr17DraftSummary,
  buildIt1DraftSummary,
  generateFormat606,
} from '@rubro/locale-do';
import { Badge, Card } from '@rubro/ui';
import { useMemo, useState } from 'react';

export function TreasuryAndDgiiPreview() {
  const [usdAmount, setUsdAmount] = useState('1000');
  const [invoiceRate, setInvoiceRate] = useState('60.00');
  const [paymentRate, setPaymentRate] = useState('61.25');

  const fxPreview = useMemo(() => {
    const amt = Number(usdAmount);
    const invR = Number(invoiceRate);
    const payR = Number(paymentRate);
    if (!Number.isFinite(amt) || amt < 0 || !Number.isFinite(invR) || invR <= 0 || !Number.isFinite(payR) || payR <= 0) {
      return null;
    }
    return computeExchangeDifference({
      direction: 'INCOMING',
      currency: 'USD',
      foreignAmount: amt,
      invoiceExchangeRate: invR,
      paymentExchangeRate: payR,
    });
  }, [usdAmount, invoiceRate, paymentRate]);

  const sample606 = useMemo(
    () =>
      generateFormat606({
        companyTaxId: '130123456',
        periodYYYYMM: '202606',
        records: [
          {
            supplierTaxId: '101010101',
            expenseType: '09',
            ncf: 'E310000000050',
            invoiceDate: '2026-06-01',
            goodsAmount: '10000.00',
            itbisBilled: '1800.00',
          },
          {
            supplierTaxId: '40212345678',
            expenseType: '02',
            ncf: 'E410000000001',
            invoiceDate: '2026-06-14',
            servicesAmount: '5000.00',
            itbisBilled: '900.00',
            itbisRetained: '900.00',
            isrRetained: '500.00',
            isrRetentionType: '02',
          },
        ],
      }),
    [],
  );

  const sampleIt1 = useMemo(
    () =>
      buildIt1DraftSummary({
        period: '202606',
        taxable18Dop: '60000.00',
        taxable16Dop: '0.00',
        exemptOperationsDop: '0.00',
        itbisCollectedDop: '10800.00',
        itbisPaidDeductibleDop: sample606.totals.itbisToAdvanceTotal,
        itbisRetainedFromThirdPartiesDop: sample606.totals.itbisRetainedTotal,
      }),
    [sample606],
  );

  const sampleIr17 = useMemo(
    () =>
      buildIr17DraftSummary({
        period: '202606',
        isrRetainedServices2PercentDop: '0.00',
        isrRetainedFees10PercentDop: sample606.totals.isrRetainedTotal,
        isrRetainedForeign27PercentDop: '16200.00',
      }),
    [sample606],
  );

  return (
    <Card
      title="Tesorería, Diferencial Cambiario y Formatos DGII (Fase 3)"
      subtitle="Simulador interactivo USD→DOP, vista previa del Formato 606 TXT y borradores mensuales IT-1 / IR-17."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">
                Diferencial Cambiario (CxC USD → DOP)
              </h3>
              {fxPreview && (
                <Badge
                  tone={
                    fxPreview.classification === 'FX_GAIN'
                      ? 'success'
                      : fxPreview.classification === 'FX_LOSS'
                        ? 'danger'
                        : 'info'
                  }
                >
                  {fxPreview.classification === 'FX_GAIN'
                    ? 'Ganancia Cambiaria'
                    : fxPreview.classification === 'FX_LOSS'
                      ? 'Pérdida Cambiaria'
                      : 'Sin Diferencia'}
                </Badge>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-600">Monto USD</span>
                <input
                  type="number"
                  step="0.01"
                  value={usdAmount}
                  onChange={(e) => setUsdAmount(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">Tasa Factura</span>
                <input
                  type="number"
                  step="0.01"
                  value={invoiceRate}
                  onChange={(e) => setInvoiceRate(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">Tasa Cobro</span>
                <input
                  type="number"
                  step="0.01"
                  value={paymentRate}
                  onChange={(e) => setPaymentRate(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-slate-800"
                />
              </label>
            </div>
            {fxPreview && (
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 text-xs">
                <div>
                  <div className="text-slate-500">Base Factura</div>
                  <div className="font-mono font-semibold text-slate-800">
                    RD$ {Number(fxPreview.baseInvoiceAmount).toLocaleString('es-DO', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Base Cobro</div>
                  <div className="font-mono font-semibold text-slate-800">
                    RD$ {Number(fxPreview.basePaymentAmount).toLocaleString('es-DO', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Diferencial</div>
                  <div className="font-mono font-semibold text-slate-900">
                    RD$ {Number(fxPreview.fxDifferenceDop).toLocaleString('es-DO', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="font-semibold text-slate-800">Borrador IT-1 (202606)</div>
              <div className="mt-2 space-y-1 text-slate-600">
                <div className="flex justify-between">
                  <span>ITBIS Cobrado</span>
                  <span className="font-mono">RD$ {sampleIt1.itbisCollectedDop}</span>
                </div>
                <div className="flex justify-between">
                  <span>ITBIS Adelantado</span>
                  <span className="font-mono">RD$ {sampleIt1.itbisPaidDeductibleDop}</span>
                </div>
                <div className="flex justify-between">
                  <span>ITBIS Retenido</span>
                  <span className="font-mono">RD$ {sampleIt1.itbisRetainedFromThirdPartiesDop}</span>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-1 font-semibold text-slate-900">
                  <span>Neto a Pagar</span>
                  <span className="font-mono">RD$ {sampleIt1.netItbisPayableDop}</span>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="font-semibold text-slate-800">Borrador IR-17 (202606)</div>
              <div className="mt-2 space-y-1 text-slate-600">
                <div className="flex justify-between">
                  <span>Honorarios 10%</span>
                  <span className="font-mono">RD$ {sampleIr17.isrRetainedFees10PercentDop}</span>
                </div>
                <div className="flex justify-between">
                  <span>Exterior 27% (E47)</span>
                  <span className="font-mono">RD$ {sampleIr17.isrRetainedForeign27PercentDop}</span>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-1 font-semibold text-slate-900">
                  <span>Total IR-17</span>
                  <span className="font-mono">RD$ {sampleIr17.totalIr17PayableDop}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-900 p-4 text-xs text-slate-100">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold text-slate-200">
              Vista Previa TXT — Formato 606 (Pre-Validador DGII)
            </span>
            <Badge tone="info">23 columnas</Badge>
          </div>
          <pre className="overflow-x-auto whitespace-pre font-mono text-[11px] leading-relaxed text-emerald-300">
            {sample606.txtContent}
          </pre>
          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-700 pt-3 text-[11px] text-slate-300">
            <span>Facturado: RD$ {sample606.totals.billedTotal}</span>
            <span>·</span>
            <span>ITBIS: RD$ {sample606.totals.itbisBilledTotal}</span>
            <span>·</span>
            <span>Ret. ITBIS: RD$ {sample606.totals.itbisRetainedTotal}</span>
            <span>·</span>
            <span>Ret. ISR: RD$ {sample606.totals.isrRetainedTotal}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
