import Decimal from 'decimal.js';

export type CurrencyCode = 'DOP' | 'USD';

export const SUPPORTED_CURRENCIES: readonly CurrencyCode[] = ['DOP', 'USD'] as const;

const MoneyDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export class CurrencyMismatchError extends Error {
  constructor(expected: CurrencyCode, actual: CurrencyCode) {
    super(`No se pueden operar monedas distintas: ${expected} y ${actual}`);
    this.name = 'CurrencyMismatchError';
  }
}

export class InvalidMonetaryOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMonetaryOperationError';
  }
}

/**
 * Objeto de valor inmutable para montos monetarios exactos.
 * Mantiene hasta 4 decimales internos para cálculos intermedios y redondea con ROUND_HALF_UP.
 */
export class Money {
  private readonly _amount: Decimal;
  private readonly _currency: CurrencyCode;

  private constructor(amount: Decimal, currency: CurrencyCode) {
    this._amount = amount.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    this._currency = currency;
  }

  static from(amount: Decimal.Value, currency: CurrencyCode = 'DOP'): Money {
    const parsed = new MoneyDecimal(amount);
    if (!parsed.isFinite()) {
      throw new InvalidMonetaryOperationError('El monto monetario debe ser un número finito.');
    }
    return new Money(parsed, currency);
  }

  static zero(currency: CurrencyCode = 'DOP'): Money {
    return new Money(new MoneyDecimal(0), currency);
  }

  static max(a: Money, b: Money): Money {
    a.assertSameCurrency(b);
    return a._amount.greaterThanOrEqualTo(b._amount) ? a : b;
  }

  static min(a: Money, b: Money): Money {
    a.assertSameCurrency(b);
    return a._amount.lessThanOrEqualTo(b._amount) ? a : b;
  }

  get amount(): Decimal {
    return this._amount;
  }

  get currency(): CurrencyCode {
    return this._currency;
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this._amount.plus(other._amount), this._currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this._amount.minus(other._amount), this._currency);
  }

  multiply(factor: Decimal.Value): Money {
    const parsedFactor = new MoneyDecimal(factor);
    if (!parsedFactor.isFinite()) {
      throw new InvalidMonetaryOperationError('El factor multiplicador debe ser finito.');
    }
    return new Money(this._amount.times(parsedFactor), this._currency);
  }

  divide(divisor: Decimal.Value): Money {
    const parsedDivisor = new MoneyDecimal(divisor);
    if (!parsedDivisor.isFinite() || parsedDivisor.isZero()) {
      throw new InvalidMonetaryOperationError('El divisor debe ser un número finito distinto de cero.');
    }
    return new Money(this._amount.dividedBy(parsedDivisor), this._currency);
  }

  /**
   * Calcula un porcentaje sobre el monto actual (ej. 18 => 18%).
   */
  percentage(ratePercent: Decimal.Value): Money {
    const rate = new MoneyDecimal(ratePercent).dividedBy(100);
    return new Money(this._amount.times(rate), this._currency);
  }

  round(decimals = 2): Money {
    return new Money(this._amount.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP), this._currency);
  }

  toFixed(decimals = 2): string {
    return this._amount.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals);
  }

  toFixedInternal(): string {
    return this._amount.toFixed(4);
  }

  equals(other: Money): boolean {
    return this._currency === other._currency && this._amount.equals(other._amount);
  }

  greaterThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this._amount.greaterThan(other._amount);
  }

  greaterThanOrEqual(other: Money): boolean {
    this.assertSameCurrency(other);
    return this._amount.greaterThanOrEqualTo(other._amount);
  }

  lessThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this._amount.lessThan(other._amount);
  }

  isZero(): boolean {
    return this._amount.isZero();
  }

  isNegative(): boolean {
    return this._amount.isNegative();
  }

  format(locale = 'es-DO'): string {
    const rounded = Number(this.toFixed(2));
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: this._currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(rounded);
  }

  toJSON(): { amount: string; currency: CurrencyCode } {
    return {
      amount: this.toFixed(2),
      currency: this._currency,
    };
  }

  private assertSameCurrency(other: Money): void {
    if (this._currency !== other._currency) {
      throw new CurrencyMismatchError(this._currency, other._currency);
    }
  }
}
