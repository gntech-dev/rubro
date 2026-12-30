'use client';

import { Badge } from '@rubro/ui';
import { useState } from 'react';

export interface DgiiReportResponse {
  format?: string;
  period?: string;
  filename?: string;
  recordCount?: number;
  excludedEcfCount?: number;
  headerLine?: string;
  txtContent?: string;
  content?: string;
  lines?: string[];
  totals?: Record<string, string | number>;
}

export type DgiiReportFormat = '606' | '607' | '608' | '609';

const REPORT_META: Record<
  DgiiReportFormat,
  { code: string; title: string; desc: string }
> = {
  '606': {
    code: '606',
    title: 'Compras',
    desc: 'Bienes y servicios recibidos',
  },
  '607': {
    code: '607',
    title: 'Ventas',
    desc: 'Ingresos y comprobantes emitidos',
  },
  '608': {
    code: '608',
    title: 'Anulados',
    desc: 'Comprobantes fiscales anulados',
  },
  '609': {
    code: '609',
    title: 'Exterior',
    desc: 'Pagos a proveedores en el exterior',
  },
};

const TOTAL_LABELS: Record<string, string> = {
  servicesTotal: 'Servicios',
  goodsTotal: 'Bienes',
  billedTotal: 'Total facturado',
  invoicedTotal: 'Total facturado',
  itbisBilledTotal: 'ITBIS facturado',
  itbisRetainedTotal: 'ITBIS retenido',
  itbisCarriedToCostTotal: 'ITBIS al costo',
  itbisToAdvanceTotal: 'ITBIS por adelantar',
  isrRetainedTotal: 'ISR retenido',
  grossAmountDop: 'Monto bruto (RD$)',
  isrRetainedDop: 'ISR retenido (RD$)',
};

const fmtMoney = new Intl.NumberFormat('es-DO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatTotalValue(value: string | number): string {
  const num = Number(value);
  if (Number.isFinite(num)) {
    return `RD$${fmtMoney.format(num)}`;
  }
  return `RD$${String(value)}`;
}

export function validReportPeriod(value: string) {
  return /^\d{4}(0[1-9]|1[0-2])$/.test(value);
}

export function DgiiReportsPanel({
  reportType,
  period,
  reportResult,
  reportLoading,
  onSelectType,
  onChangePeriod,
  onGenerate,
  onDownload,
}: {
  reportType: DgiiReportFormat;
  period: string;
  reportResult: DgiiReportResponse | null;
  reportLoading: boolean;
  onSelectType: (type: DgiiReportFormat) => void;
  onChangePeriod: (period: string) => void;
  onGenerate: () => void;
  onDownload: (text: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  const rawText = reportResult
    ? (reportResult.txtContent ??
      reportResult.content ??
      (Array.isArray(reportResult.lines) && reportResult.lines.length > 0
        ? reportResult.lines.join('\n')
        : (reportResult.headerLine ?? JSON.stringify(reportResult, null, 2))))
    : '';

  const lineCount = rawText ? rawText.split(/\r?\n/).filter((l) => l.length > 0).length : 0;

  const handleCopy = async () => {
    if (!rawText) return;
    try {
      await navigator.clipboard.writeText(rawText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.alert('No se pudo copiar. Descarga el TXT o selecciona el texto manualmente.');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Selector visual de formato */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {(Object.keys(REPORT_META) as DgiiReportFormat[]).map((key) => {
          const meta = REPORT_META[key];
          const active = reportType === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectType(key)}
              className={`rounded-xl border px-3 py-2.5 text-left transition ${
                active
                  ? 'border-emerald-300 bg-emerald-50 shadow-2xs'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-mono text-sm font-bold ${
                    active ? 'text-emerald-800' : 'text-slate-900'
                  }`}
                >
                  {meta.code}
                </span>
                {active && <Badge tone="success">Activo</Badge>}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-800">{meta.title}</div>
              <div className="text-[11px] text-slate-500">{meta.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Barra de controles */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              Período (YYYYMM)
            </div>
            <input
              aria-invalid={!validReportPeriod(period)}
              inputMode="numeric"
              value={period}
              onChange={(e) => onChangePeriod(e.target.value.replace(/\D+/g, '').slice(0, 6))}
              placeholder="202612"
              maxLength={6}
              className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
            {!validReportPeriod(period) && <span role="alert" className="block text-xs text-rose-700">Usa AAAAMM con mes de 01 a 12.</span>}
          </label>
          <button
            type="button"
            onClick={onGenerate}
            disabled={reportLoading || !validReportPeriod(period)}
            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {reportLoading ? 'Generando...' : `Generar ${reportType}`}
          </button>
        </div>

        {reportResult && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!rawText}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {copied ? 'Copiado ✓' : 'Copiar TXT'}
            </button>
            <button
              type="button"
              onClick={() => onDownload(rawText)}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Descargar TXT
            </button>
          </div>
        )}
      </div>

      {/* Resultado */}
      {reportResult && (
        <div className="space-y-3">
          {/* KPIs del reporte */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Formato y período</div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="font-mono text-base font-bold text-slate-900">{reportType}</span>
                <Badge tone="neutral">{period}</Badge>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Registros incluidos</div>
              <div className="mt-0.5 text-base font-bold text-emerald-700">
                {(reportResult.recordCount ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">e-CF excluidos</div>
              <div className="mt-0.5 text-base font-bold text-slate-900">
                {(reportResult.excludedEcfCount ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Archivo TXT</div>
              <div className="mt-0.5 truncate font-mono text-[11px] font-semibold text-slate-800">
                {reportResult.filename ?? `DGII_${reportType}_${period}.txt`}
              </div>
            </div>
          </div>

          {reportResult.totals && Object.keys(reportResult.totals).length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {Object.entries(reportResult.totals).map(([key, value]) => (
                <div
                  key={key}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <div className="text-[11px] text-slate-500">{TOTAL_LABELS[key] ?? key}</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                    {formatTotalValue(value)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {(reportResult.recordCount ?? 0) === 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              No se encontraron documentos para el formato <strong>{reportType}</strong> en el
              período <span className="font-mono font-semibold">{period}</span>. Verifica que
              existan facturas, compras o anulaciones registradas en ese mes (`YYYYMM`).
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-[11px] text-slate-400">
              <span className="font-mono">
                {reportResult.filename ?? `DGII_${reportType}_${period}.txt`}
              </span>
              <span>{lineCount} línea(s)</span>
            </div>
            <pre className="max-h-72 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
              {rawText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
