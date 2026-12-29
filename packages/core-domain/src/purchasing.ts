import Decimal from 'decimal.js';

export type ThreeWayMatchStatus =
  | 'MATCHED'
  | 'UNRECEIVED'
  | 'QUANTITY_MISMATCH'
  | 'PRICE_MISMATCH';

export interface ThreeWayMatchInput {
  orderedQty: Decimal.Value;
  orderedUnitPrice: Decimal.Value;
  receivedQty: Decimal.Value;
  billedQty: Decimal.Value;
  billedUnitPrice: Decimal.Value;
  priceTolerancePercent?: Decimal.Value;
}

export interface ThreeWayMatchResult {
  status: ThreeWayMatchStatus;
  qtyVariance: string;
  priceVariancePercent: string;
  issues: string[];
}

const MatchDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

/**
 * Evalúa el cotejo de 3 vías (Orden de Compra ↔ Recepción Física ↔ Factura del Proveedor).
 */
export function evaluateThreeWayMatch(input: ThreeWayMatchInput): ThreeWayMatchResult {
  const orderedQty = new MatchDecimal(input.orderedQty);
  const orderedPrice = new MatchDecimal(input.orderedUnitPrice);
  const receivedQty = new MatchDecimal(input.receivedQty);
  const billedQty = new MatchDecimal(input.billedQty);
  const billedPrice = new MatchDecimal(input.billedUnitPrice);
  const tolerance = new MatchDecimal(input.priceTolerancePercent ?? 0);

  const issues: string[] = [];
  const qtyVariance = billedQty.minus(receivedQty);

  let priceVariancePercent = new MatchDecimal(0);
  if (orderedPrice.greaterThan(0)) {
    priceVariancePercent = billedPrice
      .minus(orderedPrice)
      .dividedBy(orderedPrice)
      .times(100)
      .abs()
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } else if (billedPrice.greaterThan(0)) {
    priceVariancePercent = new MatchDecimal(100);
  }

  if (receivedQty.lessThanOrEqualTo(0)) {
    issues.push('No se ha registrado recepción física para la orden de compra.');
    return {
      status: 'UNRECEIVED',
      qtyVariance: qtyVariance.toFixed(4),
      priceVariancePercent: priceVariancePercent.toFixed(2),
      issues,
    };
  }

  if (billedQty.greaterThan(receivedQty)) {
    issues.push(
      `La cantidad facturada (${billedQty.toFixed(2)}) excede la cantidad recibida (${receivedQty.toFixed(2)}).`,
    );
  }

  if (billedQty.greaterThan(orderedQty)) {
    issues.push(
      `La cantidad facturada (${billedQty.toFixed(2)}) excede la cantidad ordenada (${orderedQty.toFixed(2)}).`,
    );
  }

  if (issues.length > 0) {
    return {
      status: 'QUANTITY_MISMATCH',
      qtyVariance: qtyVariance.toFixed(4),
      priceVariancePercent: priceVariancePercent.toFixed(2),
      issues,
    };
  }

  if (priceVariancePercent.greaterThan(tolerance)) {
    issues.push(
      `El precio facturado varía ${priceVariancePercent.toFixed(2)}% respecto a la OC (tolerancia permitida ${tolerance.toFixed(2)}%).`,
    );
    return {
      status: 'PRICE_MISMATCH',
      qtyVariance: qtyVariance.toFixed(4),
      priceVariancePercent: priceVariancePercent.toFixed(2),
      issues,
    };
  }

  return {
    status: 'MATCHED',
    qtyVariance: qtyVariance.toFixed(4),
    priceVariancePercent: priceVariancePercent.toFixed(2),
    issues: [],
  };
}
