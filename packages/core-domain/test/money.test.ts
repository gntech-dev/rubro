import { describe, expect, it } from 'vitest';
import { CurrencyMismatchError, Money } from '../src/money.js';

describe('Money', () => {
  it('avoids floating point precision issues', () => {
    const a = Money.from('0.1', 'DOP');
    const b = Money.from('0.2', 'DOP');
    expect(a.add(b).toFixed(2)).toBe('0.30');
  });

  it('rounds using ROUND_HALF_UP', () => {
    expect(Money.from('10.125', 'DOP').toFixed(2)).toBe('10.13');
    expect(Money.from('10.124', 'DOP').toFixed(2)).toBe('10.12');
  });

  it('calculates exact percentages and operations', () => {
    const net = Money.from('1000.00', 'DOP');
    const itbis = net.percentage(18);
    expect(itbis.toFixed(2)).toBe('180.00');
    expect(net.add(itbis).toFixed(2)).toBe('1180.00');
  });

  it('throws on currency mismatch', () => {
    const dop = Money.from('100', 'DOP');
    const usd = Money.from('100', 'USD');
    expect(() => dop.add(usd)).toThrow(CurrencyMismatchError);
  });

  it('rejects zero division', () => {
    expect(() => Money.from('100', 'DOP').divide(0)).toThrow();
  });
});
