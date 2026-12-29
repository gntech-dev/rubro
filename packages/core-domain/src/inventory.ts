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

export interface FifoLayer {
  lotCode?: string;
  expirationDate?: string;
  remainingQuantity: Decimal;
  unitCost: Money;
}

export interface FifoConsumptionEntry {
  lotCode?: string;
  expirationDate?: string;
  quantityConsumed: Decimal;
  unitCost: Money;
  totalCost: Money;
}

export interface FifoConsumptionResult {
  totalCost: Money;
  weightedUnitCost: Money;
  consumedLayers: FifoConsumptionEntry[];
  remainingLayers: FifoLayer[];
}

/**
 * Consume capas de inventario en orden estricto FIFO (primero en entrar, primero en salir).
 */
export function consumeFifoLayers(
  layers: readonly FifoLayer[],
  quantityToConsume: Decimal.Value,
): FifoConsumptionResult {
  const target = new InventoryDecimal(quantityToConsume).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  if (!target.isFinite() || target.lessThanOrEqualTo(0)) {
    throw new Error('La cantidad a consumir por FIFO debe ser mayor que cero.');
  }

  const firstLayer = layers[0];
  if (!firstLayer) {
    throw new Error('Existencia insuficiente en capas FIFO: no hay capas disponibles.');
  }

  const currency = firstLayer.unitCost.currency;
  let remainingToTake = target;
  let totalCost = Money.zero(currency);
  const consumedLayers: FifoConsumptionEntry[] = [];
  const remainingLayers: FifoLayer[] = [];

  for (const layer of layers) {
    if (layer.remainingQuantity.lessThanOrEqualTo(0)) {
      continue;
    }

    if (remainingToTake.isZero()) {
      remainingLayers.push({ ...layer });
      continue;
    }

    const take = Decimal.min(layer.remainingQuantity, remainingToTake);
    const layerCost = layer.unitCost.multiply(take).round(2);
    totalCost = totalCost.add(layerCost);
    remainingToTake = remainingToTake.minus(take);

    consumedLayers.push({
      ...(layer.lotCode ? { lotCode: layer.lotCode } : {}),
      ...(layer.expirationDate ? { expirationDate: layer.expirationDate } : {}),
      quantityConsumed: take,
      unitCost: layer.unitCost,
      totalCost: layerCost,
    });

    const left = layer.remainingQuantity.minus(take);
    if (left.greaterThan(0)) {
      remainingLayers.push({
        ...layer,
        remainingQuantity: left,
      });
    }
  }

  if (remainingToTake.greaterThan(0)) {
    throw new Error(
      `Existencia insuficiente en capas FIFO: faltan ${remainingToTake.toFixed(4)} unidades.`,
    );
  }

  return {
    totalCost,
    weightedUnitCost: totalCost.divide(target).round(4),
    consumedLayers,
    remainingLayers,
  };
}
