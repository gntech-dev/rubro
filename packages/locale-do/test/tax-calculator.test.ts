import { Money } from '@rubro/core-domain';
import { describe, expect, it } from 'vitest';
import { DominicanTaxCalculator } from '../src/tax-calculator.js';

describe('DominicanTaxCalculator (ITBIS & Retentions)', () => {
  const calculator = new DominicanTaxCalculator();

  it('calculates standard 18% ITBIS with line discount', () => {
    const result = calculator.calculateLine({
      quantity: 2,
      unitPrice: Money.from('500.00', 'DOP'),
      discountRatePercent: 10,
      taxCategory: 'STANDARD',
    });

    expect(result.netSubtotal.toFixed(2)).toBe('1000.00');
    expect(result.discountAmount.toFixed(2)).toBe('100.00');
    expect(result.taxableBase.toFixed(2)).toBe('900.00');
    expect(result.taxRatePercent.toNumber()).toBe(18);
    expect(result.taxAmount.toFixed(2)).toBe('162.00');
    expect(result.grossTotal.toFixed(2)).toBe('1062.00');
  });

  it('extracts ITBIS when price includes tax', () => {
    const result = calculator.calculateLine({
      quantity: 1,
      unitPrice: Money.from('118.00', 'DOP'),
      taxCategory: 'STANDARD',
      priceIncludesTax: true,
    });

    expect(result.taxableBase.toFixed(2)).toBe('100.00');
    expect(result.taxAmount.toFixed(2)).toBe('18.00');
    expect(result.grossTotal.toFixed(2)).toBe('118.00');
  });

  it('supports reduced 16%, zero 0%, and exempt categories', () => {
    const reduced = calculator.calculateLine({
      quantity: 1,
      unitPrice: Money.from('100.00', 'DOP'),
      taxCategory: 'REDUCED',
    });
    expect(reduced.taxAmount.toFixed(2)).toBe('16.00');

    const exempt = calculator.calculateLine({
      quantity: 1,
      unitPrice: Money.from('100.00', 'DOP'),
      taxCategory: 'EXEMPT',
    });
    expect(exempt.taxAmount.toFixed(2)).toBe('0.00');
  });

  it('calculates DGII ITBIS and ISR third-party retentions', () => {
    // Servicio profesional persona física: 100% ITBIS + 10% ISR
    const ret = calculator.calculateRetentions({
      taxableBase: Money.from('10000.00', 'DOP'),
      taxAmount: Money.from('1800.00', 'DOP'),
      taxRetentionPercent: 100,
      incomeTaxRetentionPercent: 10,
    });

    expect(ret.taxRetained.toFixed(2)).toBe('1800.00');
    expect(ret.incomeTaxRetained.toFixed(2)).toBe('1000.00');
    expect(ret.totalRetained.toFixed(2)).toBe('2800.00');
    expect(ret.netPayable.toFixed(2)).toBe('9000.00');
  });
});
