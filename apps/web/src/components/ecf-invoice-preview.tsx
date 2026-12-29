'use client';

import { Money } from '@rubro/core-domain';
import {
  buildDgiiQrUrl,
  buildEcfXml,
  DominicanTaxCalculator,
} from '@rubro/locale-do';
import { Badge, Card } from '@rubro/ui';
import { useMemo, useState } from 'react';

const taxCalculator = new DominicanTaxCalculator();

export function EcfInvoicePreview() {
  const [ecfType, setEcfType] = useState<'31' | '32'>('31');
  const [buyerTaxId, setBuyerTaxId] = useState('1-01-00157-7');
  const [buyerName, setBuyerName] = useState('Ferretería Quisqueya SRL');
  const [itemName, setItemName] = useState('Servicio de Consultoría TI');
  const [unitPrice, setUnitPrice] = useState('15000');
  const [quantity, setQuantity] = useState('1');
  const [taxCategory, setTaxCategory] = useState<'STANDARD' | 'REDUCED' | 'EXEMPT'>('STANDARD');

  const preview = useMemo(() => {
    const qty = Number(quantity);
    const price = Number(unitPrice);
    const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
    const safePrice = Number.isFinite(price) && price >= 0 ? price : 0;

    const line = taxCalculator.calculateLine({
      quantity: safeQty,
      unitPrice: Money.from(safePrice.toFixed(2), 'DOP'),
      taxCategory,
    });

    const eNcf = `E${ecfType}0000000001`;
    const issueDate = new Date('2026-12-29T15:00:00Z');
    const taxableBase18 = taxCategory === 'STANDARD' ? line.taxableBase.toFixed(2) : '0.00';
    const taxableBase16 = taxCategory === 'REDUCED' ? line.taxableBase.toFixed(2) : '0.00';
    const exemptAmount = taxCategory === 'EXEMPT' ? line.taxableBase.toFixed(2) : '0.00';
    const itbis18 = taxCategory === 'STANDARD' ? line.taxAmount.toFixed(2) : '0.00';
    const itbis16 = taxCategory === 'REDUCED' ? line.taxAmount.toFixed(2) : '0.00';

    const xml = buildEcfXml({
      ecfType,
      eNcf,
      issueDate,
      currency: 'DOP',
      emitter: {
        taxId: '1-01-00157-7',
        legalName: 'Rubro Demo SRL',
      },
      ...(ecfType === '31'
        ? {
            buyer: {
              taxId: buyerTaxId || '1-01-00157-7',
              legalName: buyerName || 'Comprador SRL',
            },
          }
        : {}),
      items: [
        {
          lineNumber: 1,
          name: itemName || 'Producto / Servicio',
          itemType: 'SERVICE',
          quantity: String(safeQty),
          unitPrice: safePrice.toFixed(4),
          taxCategory,
          taxRatePercent: line.taxRatePercent.toFixed(0),
          taxableAmount: line.taxableBase.toFixed(2),
          taxAmount: line.taxAmount.toFixed(2),
        },
      ],
      taxableBase18,
      taxableBase16,
      exemptAmount,
      itbis18,
      itbis16,
      totalItbis: line.taxAmount.toFixed(2),
      totalAmount: line.grossTotal.toFixed(2),
    });

    const qrUrl = buildDgiiQrUrl({
      environment: 'precert',
      emitterRnc: '1-01-00157-7',
      buyerTaxId: ecfType === '31' ? buyerTaxId : undefined,
      eNcf,
      issueDate,
      grandTotal: line.grossTotal.toFixed(2),
      signatureDateTime: issueDate,
      securityCode: 'Rb12Xk',
      isConsumptionSummary: ecfType === '32' && Number(line.grossTotal.toFixed(2)) < 250000,
    });

    return { line, eNcf, xml, qrUrl };
  }, [ecfType, buyerTaxId, buyerName, itemName, unitPrice, quantity, taxCategory]);

  return (
    <Card
      title="Simulador de Factura Electrónica e-CF (E31 / E32)"
      subtitle="Vista previa en vivo del XML DGII (Ley 32-23) y URL oficial de verificación QR generados con @rubro/locale-do."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ecf-type" className="block text-xs font-medium text-slate-700">
                Tipo de Comprobante
              </label>
              <select
                id="ecf-type"
                value={ecfType}
                onChange={(e) => setEcfType(e.target.value as '31' | '32')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="31">E31 — Crédito Fiscal</option>
                <option value="32">E32 — Consumo Final</option>
              </select>
            </div>
            <div>
              <label htmlFor="ecf-tax" className="block text-xs font-medium text-slate-700">
                Categoría ITBIS
              </label>
              <select
                id="ecf-tax"
                value={taxCategory}
                onChange={(e) =>
                  setTaxCategory(e.target.value as 'STANDARD' | 'REDUCED' | 'EXEMPT')
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="STANDARD">ITBIS 18% (General)</option>
                <option value="REDUCED">ITBIS 16% (Reducido)</option>
                <option value="EXEMPT">Exento (0%)</option>
              </select>
            </div>
          </div>

          {ecfType === '31' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ecf-buyer-rnc" className="block text-xs font-medium text-slate-700">
                  RNC / Cédula Comprador
                </label>
                <input
                  id="ecf-buyer-rnc"
                  type="text"
                  value={buyerTaxId}
                  onChange={(e) => setBuyerTaxId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ecf-buyer-name" className="block text-xs font-medium text-slate-700">
                  Razón Social Comprador
                </label>
                <input
                  id="ecf-buyer-name"
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="ecf-item" className="block text-xs font-medium text-slate-700">
              Producto / Servicio
            </label>
            <input
              id="ecf-item"
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ecf-qty" className="block text-xs font-medium text-slate-700">
                Cantidad
              </label>
              <input
                id="ecf-qty"
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ecf-price" className="block text-xs font-medium text-slate-700">
                Precio Unitario (DOP)
              </label>
              <input
                id="ecf-price"
                type="number"
                min="0"
                step="10"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
            <div>
              <p className="text-slate-500">Base Imponible</p>
              <p className="font-mono font-semibold text-slate-900">
                {preview.line.taxableBase.format()}
              </p>
            </div>
            <div>
              <p className="text-slate-500">ITBIS</p>
              <p className="font-mono font-semibold text-slate-900">
                {preview.line.taxAmount.format()}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Total e-CF</p>
              <p className="font-mono font-semibold text-emerald-700">
                {preview.line.grossTotal.format()}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">XML e-CF Generado</span>
            <Badge tone="info">{preview.eNcf}</Badge>
          </div>
          <pre className="max-h-56 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-200">
            {preview.xml}
          </pre>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
            <p className="text-[11px] font-medium text-slate-600">URL Timbre QR DGII (precert):</p>
            <p className="mt-1 break-all font-mono text-[11px] text-slate-800">{preview.qrUrl}</p>
          </div>
        </div>
      </div>
    </Card>
  );
}
