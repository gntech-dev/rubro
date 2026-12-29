'use client';

import {
  DO_STANDARD_CHART_OF_ACCOUNTS,
  buildSaleJournalLines,
  computeIncomeStatement,
  computeTrialBalance,
  formatThermalTicket,
} from '@rubro/core-domain';
import { Badge, Card } from '@rubro/ui';
import { useMemo, useState } from 'react';

interface DemoProduct {
  barcode: string;
  name: string;
  unitPrice: number;
  taxRate: number;
}

const DEMO_PRODUCTS: DemoProduct[] = [
  { barcode: '7460001001', name: 'Café Santo Domingo 1lb', unitPrice: 350, taxRate: 16 },
  { barcode: '7460001002', name: 'Agua Planeta Azul 20oz', unitPrice: 35, taxRate: 0 },
  { barcode: '7460001003', name: 'Cemento Gris 42.5kg', unitPrice: 520, taxRate: 18 },
];

export function PosAndAccountingPreview() {
  const [scanInput, setScanInput] = useState('');
  const [cart, setCart] = useState<Array<DemoProduct & { qty: number }>>([
    { ...DEMO_PRODUCTS[0]!, qty: 2 },
    { ...DEMO_PRODUCTS[1]!, qty: 1 },
  ]);
  const [tendered, setTendered] = useState('1000');
  const [ticketWidth, setTicketWidth] = useState<'58mm' | '80mm'>('58mm');

  const addProduct = (product: DemoProduct) => {
    setCart((prev) => {
      const existing = prev.find((p) => p.barcode === product.barcode);
      if (existing) {
        return prev.map((p) => (p.barcode === product.barcode ? { ...p, qty: p.qty + 1 } : p));
      }
      return [...prev, { ...product, qty: 1 }];
    });
  };

  const handleScanKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const query = scanInput.trim().toLowerCase();
    const match = DEMO_PRODUCTS.find(
      (p) => p.barcode === query || p.name.toLowerCase().includes(query),
    );
    if (match) {
      addProduct(match);
      setScanInput('');
    }
  };

  const computed = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    const items = cart.map((item) => {
      const lineSub = item.unitPrice * item.qty;
      const lineTax = (lineSub * item.taxRate) / 100;
      subtotal += lineSub;
      taxTotal += lineTax;
      return {
        name: item.name,
        quantity: item.qty,
        lineTotal: lineSub.toFixed(2),
      };
    });

    const grandTotal = subtotal + taxTotal;
    const tenderedNum = Math.max(0, Number(tendered) || 0);
    const change = Math.max(0, tenderedNum - grandTotal);

    const ticket = formatThermalTicket({
      companyName: 'Rubro Demo SRL',
      rnc: '130123456',
      receiptNumber: 'POS-000001',
      date: '2026-06-30',
      items,
      subtotal: subtotal.toFixed(2),
      taxTotal: taxTotal.toFixed(2),
      grandTotal: grandTotal.toFixed(2),
      tendered: tenderedNum.toFixed(2),
      change: change.toFixed(2),
      width: ticketWidth,
    });

    const saleEntry = {
      entryNumber: 'AS-000001',
      entryDate: '2026-06-30',
      sourceType: 'POS' as const,
      description: 'Venta POS mostrador',
      lines: buildSaleJournalLines({
        subtotal: subtotal.toFixed(2),
        taxTotal: taxTotal.toFixed(2),
        isCash: true,
        cogsAmount: (subtotal * 0.55).toFixed(2),
      }),
    };

    const accounts = [...DO_STANDARD_CHART_OF_ACCOUNTS];
    const trial = computeTrialBalance(accounts, [saleEntry]);
    const income = computeIncomeStatement(accounts, [saleEntry]);

    return { subtotal, taxTotal, grandTotal, change, ticket, trial, income };
  }, [cart, tendered, ticketWidth]);

  return (
    <Card
      title="POS Ligero de Mostrador y Contabilidad Automática (Fase 5)"
      subtitle="Escáner rápido por teclado, ticket térmico 58mm/80mm y generación instantánea de Balance de Comprobación y Estado de Resultados."
    >
      <div className="grid gap-6 lg:grid-cols-2 text-xs">
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Escanear código (ej. 7460001001) y presionar Enter..."
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              onKeyDown={handleScanKeyDown}
              className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800"
            />
            <button
              type="button"
              onClick={() => setCart([])}
              className="rounded border border-slate-300 bg-slate-100 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-200"
            >
              Limpiar
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {DEMO_PRODUCTS.map((p) => (
              <button
                key={p.barcode}
                type="button"
                onClick={() => addProduct(p)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left hover:border-emerald-400 hover:bg-emerald-50"
              >
                <div className="font-semibold text-slate-800">{p.name}</div>
                <div className="font-mono text-[10px] text-slate-500">
                  {p.barcode} · RD$ {p.unitPrice} ({p.taxRate}% ITBIS)
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <label className="space-y-1">
              <span className="text-slate-600">Efectivo Recibido (RD$)</span>
              <input
                type="number"
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600">Ancho de Ticket Térmico</span>
              <select
                value={ticketWidth}
                onChange={(e) => setTicketWidth(e.target.value === '80mm' ? '80mm' : '58mm')}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-slate-800"
              >
                <option value="58mm">58mm (32 columnas)</option>
                <option value="80mm">80mm (48 columnas)</option>
              </select>
            </label>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800">
                Asiento Automático &amp; Estado de Resultados
              </span>
              <Badge tone={computed.trial.isBalanced ? 'success' : 'danger'}>
                {computed.trial.isBalanced ? 'Partida Doble OK' : 'Desbalanceado'}
              </Badge>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Balance de Comprobación (Déb = Créd)</span>
              <span className="font-mono">RD$ {computed.trial.totalDebits}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Ingresos por Ventas (4101)</span>
              <span className="font-mono">RD$ {computed.income.totalRevenue}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Costo de Ventas Est. (5101)</span>
              <span className="font-mono">RD$ {computed.income.totalCogs}</span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-1 font-semibold text-emerald-700">
              <span>Utilidad Bruta</span>
              <span className="font-mono">RD$ {computed.income.grossProfit}</span>
            </div>
          </div>
        </div>

        <div className="rounded-lg bg-slate-900 p-4 text-slate-100">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold text-slate-200">
              Vista Previa Ticket Térmico ({ticketWidth})
            </span>
            <Badge tone="info">Total RD$ {computed.grandTotal.toFixed(2)}</Badge>
          </div>
          <pre className="overflow-x-auto whitespace-pre font-mono text-[11px] leading-snug text-emerald-300">
            {computed.ticket}
          </pre>
        </div>
      </div>
    </Card>
  );
}
