import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { consumeFifoLayers, type FifoLayer } from '../src/inventory.js';
import { Money } from '../src/money.js';
import { evaluateThreeWayMatch } from '../src/purchasing.js';

describe('FIFO layers & 3-way match', () => {
  it('consumes FIFO inventory layers oldest-first', () => {
    const layers: FifoLayer[] = [
      { lotCode: 'LOTE-A', remainingQuantity: new Decimal(5), unitCost: Money.from('100', 'DOP') },
      { lotCode: 'LOTE-B', remainingQuantity: new Decimal(10), unitCost: Money.from('120', 'DOP') },
    ];

    const res = consumeFifoLayers(layers, 8);
    expect(res.consumedLayers).toHaveLength(2);
    expect(res.consumedLayers[0]?.lotCode).toBe('LOTE-A');
    expect(res.consumedLayers[0]?.quantityConsumed.toNumber()).toBe(5);
    expect(res.consumedLayers[1]?.lotCode).toBe('LOTE-B');
    expect(res.consumedLayers[1]?.quantityConsumed.toNumber()).toBe(3);
    // 5*100 + 3*120 = 860
    expect(res.totalCost.toFixed(2)).toBe('860.00');
    expect(res.remainingLayers).toHaveLength(1);
    expect(res.remainingLayers[0]?.remainingQuantity.toNumber()).toBe(7);

    expect(() => consumeFifoLayers(layers, 20)).toThrow();
  });

  it('evaluates all 3-way match statuses accurately', () => {
    expect(
      evaluateThreeWayMatch({
        orderedQty: 10,
        orderedUnitPrice: 100,
        receivedQty: 10,
        billedQty: 10,
        billedUnitPrice: 100,
      }).status,
    ).toBe('MATCHED');

    expect(
      evaluateThreeWayMatch({
        orderedQty: 10,
        orderedUnitPrice: 100,
        receivedQty: 0,
        billedQty: 5,
        billedUnitPrice: 100,
      }).status,
    ).toBe('UNRECEIVED');

    expect(
      evaluateThreeWayMatch({
        orderedQty: 10,
        orderedUnitPrice: 100,
        receivedQty: 5,
        billedQty: 8,
        billedUnitPrice: 100,
      }).status,
    ).toBe('QUANTITY_MISMATCH');

    expect(
      evaluateThreeWayMatch({
        orderedQty: 10,
        orderedUnitPrice: 100,
        receivedQty: 10,
        billedQty: 10,
        billedUnitPrice: 115,
        priceTolerancePercent: 2,
      }).status,
    ).toBe('PRICE_MISMATCH');
  });
});
