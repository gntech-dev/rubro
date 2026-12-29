'use client';

import {
  calculateWeightedAverageCost,
  evaluateThreeWayMatch,
  Money,
} from '@rubro/core-domain';
import { Badge, Card } from '@rubro/ui';
import { useMemo, useState } from 'react';

export function KardexAndMatchPreview() {
  const [currentQty, setCurrentQty] = useState('10');
  const [currentCost, setCurrentCost] = useState('400');
  const [incomingQty, setIncomingQty] = useState('10');
  const [incomingCost, setIncomingCost] = useState('460');

  const [orderedQty, setOrderedQty] = useState('10');
  const [orderedPrice, setOrderedPrice] = useState('400');
  const [receivedQty, setReceivedQty] = useState('5');
  const [billedQty, setBilledQty] = useState('8');
  const [billedPrice, setBilledPrice] = useState('400');

  const avgCost = useMemo(() => {
    const cq = Math.max(0, Number(currentQty) || 0);
    const iq = Math.max(1, Number(incomingQty) || 1);
    const cc = Math.max(0, Number(currentCost) || 0);
    const ic = Math.max(0, Number(incomingCost) || 0);
    return calculateWeightedAverageCost({
      currentQuantity: cq,
      currentUnitCost: Money.from(cc.toFixed(2), 'DOP'),
      incomingQuantity: iq,
      incomingUnitCost: Money.from(ic.toFixed(2), 'DOP'),
    });
  }, [currentQty, currentCost, incomingQty, incomingCost]);

  const matchResult = useMemo(
    () =>
      evaluateThreeWayMatch({
        orderedQty: Number(orderedQty) || 0,
        orderedUnitPrice: Number(orderedPrice) || 0,
        receivedQty: Number(receivedQty) || 0,
        billedQty: Number(billedQty) || 0,
        billedUnitPrice: Number(billedPrice) || 0,
        priceTolerancePercent: 1,
      }),
    [orderedQty, orderedPrice, receivedQty, billedQty, billedPrice],
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card
        title="Kárdex: Costo Promedio Ponderado (CPP)"
        subtitle="Simulación en vivo con @rubro/core-domain (Decimal.js, precisión exacta)."
      >
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label htmlFor="k-cq" className="block font-medium text-slate-700">
              Existencia Actual
            </label>
            <input
              id="k-cq"
              type="number"
              min="0"
              value={currentQty}
              onChange={(e) => setCurrentQty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="k-cc" className="block font-medium text-slate-700">
              Costo Actual (DOP)
            </label>
            <input
              id="k-cc"
              type="number"
              min="0"
              value={currentCost}
              onChange={(e) => setCurrentCost(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="k-iq" className="block font-medium text-slate-700">
              Entrada (Recepción OC)
            </label>
            <input
              id="k-iq"
              type="number"
              min="1"
              value={incomingQty}
              onChange={(e) => setIncomingQty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="k-ic" className="block font-medium text-slate-700">
              Costo Entrada (DOP)
            </label>
            <input
              id="k-ic"
              type="number"
              min="0"
              value={incomingCost}
              onChange={(e) => setIncomingCost(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between rounded-lg bg-slate-50 p-3 text-xs">
          <div>
            <p className="text-slate-500">Nuevo Stock Total</p>
            <p className="font-mono text-sm font-semibold text-slate-900">
              {(Number(currentQty) || 0) + (Number(incomingQty) || 0)} und.
            </p>
          </div>
          <div className="text-right">
            <p className="text-slate-500">Nuevo Costo Promedio</p>
            <p className="font-mono text-sm font-semibold text-emerald-700">{avgCost.format()}</p>
          </div>
        </div>
      </Card>

      <Card
        title="Cotejo de 3 Vías (OC ↔ Recepción ↔ Factura)"
        subtitle="Bloquea pagos cuando la factura del proveedor no coincide con lo recibido."
      >
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <label htmlFor="m-oq" className="block font-medium text-slate-700">
              Cant. OC
            </label>
            <input
              id="m-oq"
              type="number"
              min="0"
              value={orderedQty}
              onChange={(e) => setOrderedQty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="m-rq" className="block font-medium text-slate-700">
              Recibido
            </label>
            <input
              id="m-rq"
              type="number"
              min="0"
              value={receivedQty}
              onChange={(e) => setReceivedQty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="m-bq" className="block font-medium text-slate-700">
              Facturado
            </label>
            <input
              id="m-bq"
              type="number"
              min="0"
              value={billedQty}
              onChange={(e) => setBilledQty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
          <div>
            <label htmlFor="m-op" className="block font-medium text-slate-700">
              Precio OC (DOP)
            </label>
            <input
              id="m-op"
              type="number"
              min="0"
              value={orderedPrice}
              onChange={(e) => setOrderedPrice(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="m-bp" className="block font-medium text-slate-700">
              Precio Factura (DOP)
            </label>
            <input
              id="m-bp"
              type="number"
              min="0"
              value={billedPrice}
              onChange={(e) => setBilledPrice(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </div>
        </div>
        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-700">Estado del Cotejo</span>
            <Badge tone={matchResult.status === 'MATCHED' ? 'success' : 'danger'}>
              {matchResult.status}
            </Badge>
          </div>
          {matchResult.issues.length > 0 && (
            <p className="mt-2 text-rose-700">{matchResult.issues[0]}</p>
          )}
        </div>
      </Card>
    </div>
  );
}
