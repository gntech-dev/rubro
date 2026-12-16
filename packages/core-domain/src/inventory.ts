import Decimal from 'decimal.js';
import { CurrencyCode, Money } from './money.js';

export type InventoryMovementType =
  | 'PURCHASE_RECEIPT'
  | 'SALE_DISPATCH'
  | 'RETURN_IN'
  | 'RETURN_OUT'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'ADJUSTMENT_IN'
  | 'ADJUSTMENT_OUT';

export interface StockState {
  quantity: Decimal;
  averageUnitCost: Money;
}

export interface InventoryMovementInput {
  type: InventoryMovementType;
  quantity: Decimal.Value;
  unitCost?: Money;
}

export interface InventoryLedgerEntryResult {
  movementType: InventoryMovementType;
  quantityDelta: Decimal;
  unitCostApplied: Money;
  totalValueDelta: Money;
  newQuantity: Decimal;
  newAverageUnitCost: Money;
  newTotalValue: Money;
}

const InventoryDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

const INBOUND_MOVEMENTS = new Set<InventoryMovementType>([
  'PURCHASE_RECEIPT',
  'RETURN_IN',
  'TRANSFER_IN',
  'ADJUSTMENT_IN',
]);

/**
 * Calcula el nuevo Costo Promedio Ponderado (CPP) tras una entrada de inventario.
 */
export function calculateWeightedAverageCost(params: {
  currentQuantity: Decimal.Value;
  currentUnitCost: Money;
  incomingQuantity: Decimal.Value;
  incomingUnitCost: Money;
}): Money {
  const currentQty = new InventoryDecimal(params.currentQuantity);
  const incomingQty = new InventoryDecimal(params.incomingQuantity);

  if (incomingQty.lessThanOrEqualTo(0)) {
    throw new Error('La cantidad entrante debe ser mayor que cero para recalcular el costo promedio.');
  }

  if (currentQty.lessThan(0)) {
    throw new Error('La existencia actual no puede ser negativa al recalcular el costo promedio.');
  }

  const totalQty = currentQty.plus(incomingQty);
  const currentTotal = params.currentUnitCost.multiply(currentQty);
  const incomingTotal = params.incomingUnitCost.multiply(incomingQty);

  return currentTotal.add(incomingTotal).divide(totalQty);
}

/**
 * Aplica un movimiento inmutable de Kárdex sobre el estado actual de un producto en almacén.
 */
export function applyInventoryMovement(
  state: StockState,
  input: InventoryMovementInput,
): InventoryLedgerEntryResult {
  const qty = new InventoryDecimal(input.quantity).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  if (!qty.isFinite() || qty.lessThanOrEqualTo(0)) {
    throw new Error('La cantidad del movimiento de inventario debe ser positiva.');
  }

  const currency: CurrencyCode = state.averageUnitCost.currency;
  const isInbound = INBOUND_MOVEMENTS.has(input.type);

  if (isInbound) {
    const unitCost = input.unitCost ?? state.averageUnitCost;
    const newAverageUnitCost = calculateWeightedAverageCost({
      currentQuantity: state.quantity,
      currentUnitCost: state.averageUnitCost,
      incomingQuantity: qty,
      incomingUnitCost: unitCost,
    });
    const newQuantity = state.quantity.plus(qty).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const totalValueDelta = unitCost.multiply(qty).round(2);
    const newTotalValue = newAverageUnitCost.multiply(newQuantity).round(2);

    return {
      movementType: input.type,
      quantityDelta: qty,
      unitCostApplied: unitCost,
      totalValueDelta,
      newQuantity,
      newAverageUnitCost,
      newTotalValue,
    };
  }

  if (state.quantity.lessThan(qty)) {
    throw new Error(
      `Existencia insuficiente en almacén: disponible ${state.quantity.toFixed(4)}, requerido ${qty.toFixed(4)}.`,
    );
  }

  const unitCost = state.averageUnitCost;
  const quantityDelta = qty.negated();
  const newQuantity = state.quantity.minus(qty).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const totalValueDelta = unitCost.multiply(quantityDelta).round(2);
  const newAverageUnitCost = newQuantity.isZero() ? Money.zero(currency) : state.averageUnitCost;
  const newTotalValue = newAverageUnitCost.multiply(newQuantity).round(2);

  return {
    movementType: input.type,
    quantityDelta,
    unitCostApplied: unitCost,
    totalValueDelta,
    newQuantity,
    newAverageUnitCost,
    newTotalValue,
  };
}
