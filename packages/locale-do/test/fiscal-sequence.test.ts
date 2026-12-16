import { describe, expect, it } from 'vitest';
import {
  DominicanFiscalSequenceValidator,
  parseFiscalSequence,
  validateEcfNumber,
  validateNcfNumber,
} from '../src/fiscal-sequence.js';

describe('DGII Fiscal Sequences (e-CF & NCF)', () => {
  it('validates all official e-CF types (13 chars)', () => {
    const parsed = validateEcfNumber('e310000000001');
    expect(parsed.valid).toBe(true);
    expect(parsed.series).toBe('E');
    expect(parsed.documentTypeCode).toBe('31');
    expect(parsed.sequenceNumber).toBe(1);
    expect(parsed.normalized).toBe('E310000000001');
    expect(parsed.isElectronic).toBe(true);

    expect(validateEcfNumber('E470000000099').valid).toBe(true);
  });

  it('rejects invalid e-CF types or zero sequence', () => {
    expect(validateEcfNumber('E350000000001').valid).toBe(false);
    expect(validateEcfNumber('E310000000000').valid).toBe(false);
    expect(validateEcfNumber('E310000001').valid).toBe(false);
  });

  it('validates legacy/contingency B-series NCFs (11 chars)', () => {
    const parsed = validateNcfNumber('B0100000042');
    expect(parsed.valid).toBe(true);
    expect(parsed.series).toBe('B');
    expect(parsed.documentTypeCode).toBe('01');
    expect(parsed.sequenceNumber).toBe(42);
    expect(parsed.isElectronic).toBe(false);

    expect(parseFiscalSequence('B1100000001').valid).toBe(true);
    expect(new DominicanFiscalSequenceValidator().parseAndValidate('X0100000001').valid).toBe(false);
  });
});
