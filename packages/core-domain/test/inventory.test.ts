import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { applyInventoryMovement, calculateWeightedAverageCost } from '../src/inventory.js';
import { Money } from '../src/money.js';

describe('Inventory Kardex', () => {
  it('calculates weighted average cost on receipt', () => {
    const nextCost = calculateWeightedAverageCost({
      currentQuantity: 10,
      currentUnitCost: Money.from('100.00', 'DOP'),
      incomingQuantity: 10,
      incomingUnitCost: Money.from('150.00', 'DOP'),
    });

    expect(nextCost.toFixed(2)).toBe('125.00');
  });

  it('applies inbound and outbound movements immutably', () => {
    const afterReceipt = applyInventoryMovement(
      { quantity: new Decimal(10), averageUnitCost: Money.from('100.00', 'DOP') },
      { type: 'PURCHASE_RECEIPT', quantity: 10, unitCost: Money.from('150.00', 'DOP') },
    );

    expect(afterReceipt.newQuantity.toNumber()).toBe(20);
    expect(afterReceipt.newAverageUnitCost.toFixed(2)).toBe('125.00');

    const afterDispatch = applyInventoryMovement(
      { quantity: afterReceipt.newQuantity, averageUnitCost: afterReceipt.newAverageUnitCost },
      { type: 'SALE_DISPATCH', quantity: 5 },
    );

    expect(afterDispatch.newQuantity.toNumber()).toBe(15);
    expect(afterDispatch.unitCostApplied.toFixed(2)).toBe('125.00');
    expect(afterDispatch.newTotalValue.toFixed(2)).toBe('1875.00');
  });

  it('prevents negative inventory', () => {
    expect(() =>
      applyInventoryMovement(
        { quantity: new Decimal(2), averageUnitCost: Money.from('100.00', 'DOP') },
        { type: 'SALE_DISPATCH', quantity: 3 },
      ),
    ).toThrow();
  });

  it('resets average cost to zero when stock reaches zero', () => {
    const result = applyInventoryMovement(
      { quantity: new Decimal(4), averageUnitCost: Money.from('50.00', 'DOP') },
      { type: 'SALE_DISPATCH', quantity: 4 },
    );

    expect(result.newQuantity.isZero()).toBe(true);
    expect(result.newAverageUnitCost.isZero()).toBe(true);
  });
});
