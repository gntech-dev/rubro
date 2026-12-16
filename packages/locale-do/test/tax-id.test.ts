import { describe, expect, it } from 'vitest';
import {
  DominicanTaxIdValidator,
  validateCedula,
  validateDominicanTaxId,
  validateRnc,
} from '../src/tax-id.js';

describe('Dominican Tax ID Validators (RNC & Cédula)', () => {
  it('validates standard RNCs with Modulo 11', () => {
    const res = validateRnc('1-01-00157-7');
    expect(res.valid).toBe(true);
    expect(res.kind).toBe('RNC');
    expect(res.normalized).toBe('101001577');
    expect(res.formatted).toBe('1-01-00157-7');
  });

  it('handles RNC remainder 0 (check digit 2) and remainder 1 (check digit 1)', () => {
    // 1*7 + 2*2 = 11 -> rem 0 -> expected 2
    expect(validateRnc('100000022').valid).toBe(true);
    expect(validateRnc('100000020').valid).toBe(false);

    // 1*7 + 1*3 + 1*2 = 12 -> rem 1 -> expected 1
    expect(validateRnc('100000111').valid).toBe(true);
    expect(validateRnc('100000110').valid).toBe(false);
  });

  it('rejects malformed or all-zero RNCs', () => {
    expect(validateRnc('000000000').valid).toBe(false);
    expect(validateRnc('1-01-00157-8').valid).toBe(false);
    expect(validateRnc('12345').valid).toBe(false);
  });

  it('validates JCE Cédulas using Luhn Modulo 10', () => {
    for (const sample of ['402-2028973-6', '001-1823759-3', '223-0089780-2', '054-0150790-9']) {
      const res = validateCedula(sample);
      expect(res.valid).toBe(true);
      expect(res.kind).toBe('CEDULA');
      expect(res.formatted).toBe(sample);
    }
  });

  it('rejects invalid or all-zero Cédulas', () => {
    expect(validateCedula('402-2028973-4').valid).toBe(false);
    expect(validateCedula('000-0000000-0').valid).toBe(false);
    expect(validateCedula('123456').valid).toBe(false);
  });

  it('dispatches RNC vs Cédula via DominicanTaxIdValidator', () => {
    const validator = new DominicanTaxIdValidator();
    expect(validator.countryCode).toBe('DO');
    expect(validator.validate('101001577').kind).toBe('RNC');
    expect(validator.validate('40220289736').kind).toBe('CEDULA');
    expect(validateDominicanTaxId('123').valid).toBe(false);
  });
});
