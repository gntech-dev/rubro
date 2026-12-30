import { expect, it } from 'vitest';
import { returnShare } from '../src/pos-return.js';

const line = { quantity: '3', lineTotal: '10.00', lineTax: '1.79', discountAmount: '0.01' };

it('allocates residual cents exactly once without subtracting the discount twice', () => {
  expect([0, 1, 2].map(previous => returnShare(line, 1, previous).grandTotal)).toEqual(['3.93', '3.93', '3.93']);
  expect(returnShare(line, 1, 1)).toEqual({ subtotal: '3.34', taxTotal: '0.59', grandTotal: '3.93', discount: '0.01' });
  expect(returnShare(line, 3).grandTotal).toBe('11.79');
  expect(returnShare(line, 2, 1).grandTotal).toBe('7.86');
});

it('rejects invalid quantities and returns beyond the remainder', () => {
  for (const qty of [0, -1, 0.5, 2, Infinity]) expect(() => returnShare(line, qty, 2)).toThrow();
  expect(() => returnShare(line, 1, -1)).toThrow();
});
