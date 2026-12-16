import { Money } from '@rubro/core-domain';
import type {
  RetentionResult,
  RetentionRuleInput,
  TaxCalculator,
  TaxLineInput,
  TaxLineResult,
} from '@rubro/fiscal-engine';
import Decimal from 'decimal.js';
import { DO_ITBIS_RATES, resolveEffectiveRecord } from './parameters.js';

const TaxDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export class DominicanTaxCalculator implements TaxCalculator {
  readonly countryCode = 'DO' as const;

  getRatePercent(category: TaxLineInput['taxCategory'], asOfDate: Date = new Date()): Decimal {
    const rates = resolveEffectiveRecord(DO_ITBIS_RATES, asOfDate);
    switch (category) {
      case 'STANDARD':
        return new TaxDecimal(rates.standardPercent);
      case 'REDUCED':
        return new TaxDecimal(rates.reducedPercent);
      case 'ZERO':
        return new TaxDecimal(rates.zeroPercent);
      case 'EXEMPT':
        return new TaxDecimal(rates.exemptPercent);
    }
  }

  calculateLine(input: TaxLineInput): TaxLineResult {
    const quantity = new TaxDecimal(input.quantity);
    if (!quantity.isFinite() || quantity.isNegative()) {
      throw new Error('La cantidad de la línea no puede ser negativa.');
    }

    const discountPercent = new TaxDecimal(input.discountRatePercent ?? 0);
    if (discountPercent.lessThan(0) || discountPercent.greaterThan(100)) {
      throw new Error('El porcentaje de descuento debe estar entre 0 y 100.');
    }

    const taxRatePercent = this.getRatePercent(input.taxCategory, input.asOfDate);
    const currency = input.unitPrice.currency;

    if (input.priceIncludesTax) {
      const grossBeforeDiscount = input.unitPrice.multiply(quantity);
      const discountAmount = grossBeforeDiscount.percentage(discountPercent);
      const grossTotal = grossBeforeDiscount.subtract(discountAmount).round(2);
      const divisor = new TaxDecimal(1).plus(taxRatePercent.dividedBy(100));
      const taxableBase = grossTotal.divide(divisor).round(2);
      const taxAmount = grossTotal.subtract(taxableBase).round(2);

      return {
        netSubtotal: grossBeforeDiscount.divide(divisor).round(2),
        discountAmount: discountAmount.divide(divisor).round(2),
        taxableBase,
        taxRatePercent,
        taxAmount,
        grossTotal,
      };
    }

    const netSubtotal = input.unitPrice.multiply(quantity).round(2);
    const discountAmount = netSubtotal.percentage(discountPercent).round(2);
    const taxableBase = netSubtotal.subtract(discountAmount).round(2);
    const taxAmount = taxableBase.percentage(taxRatePercent).round(2);
    const grossTotal = taxableBase.add(taxAmount).round(2);

    if (grossTotal.isNegative()) {
      return {
        netSubtotal: Money.zero(currency),
        discountAmount: Money.zero(currency),
        taxableBase: Money.zero(currency),
        taxRatePercent,
        taxAmount: Money.zero(currency),
        grossTotal: Money.zero(currency),
      };
    }

    return {
      netSubtotal,
      discountAmount,
      taxableBase,
      taxRatePercent,
      taxAmount,
      grossTotal,
    };
  }

  calculateRetentions(input: RetentionRuleInput): RetentionResult {
    const taxRetentionPercent = new TaxDecimal(input.taxRetentionPercent ?? 0);
    const incomeRetentionPercent = new TaxDecimal(input.incomeTaxRetentionPercent ?? 0);

    if (taxRetentionPercent.lessThan(0) || taxRetentionPercent.greaterThan(100)) {
      throw new Error('El porcentaje de retención de ITBIS debe estar entre 0 y 100.');
    }

    if (incomeRetentionPercent.lessThan(0) || incomeRetentionPercent.greaterThan(100)) {
      throw new Error('El porcentaje de retención de ISR debe estar entre 0 y 100.');
    }

    const taxRetained = input.taxAmount.percentage(taxRetentionPercent).round(2);
    const incomeTaxRetained = input.taxableBase.percentage(incomeRetentionPercent).round(2);
    const totalRetained = taxRetained.add(incomeTaxRetained).round(2);
    const grossInvoiceTotal = input.taxableBase.add(input.taxAmount).round(2);
    const netPayable = grossInvoiceTotal.subtract(totalRetained).round(2);

    return {
      taxRetained,
      incomeTaxRetained,
      totalRetained,
      netPayable,
    };
  }
}
