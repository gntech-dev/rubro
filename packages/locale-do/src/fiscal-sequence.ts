import type { FiscalSequenceParseResult, FiscalSequenceValidator } from '@rubro/fiscal-engine';
import { DO_ECF_TYPES, DO_NCF_TYPES } from './parameters.js';

const ECF_REGEX = /^E(31|32|33|34|41|43|44|45|46|47)(\d{10})$/;
const NCF_REGEX = /^B(01|02|03|04|11|12|13|14|15|16|17)(\d{8})$/;

export type DoEcfTypeCode = keyof typeof DO_ECF_TYPES;
export type DoNcfTypeCode = keyof typeof DO_NCF_TYPES;

export function normalizeFiscalSequence(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function validateEcfNumber(raw: string): FiscalSequenceParseResult {
  const normalized = normalizeFiscalSequence(raw);
  const match = ECF_REGEX.exec(normalized);

  if (!match) {
    return {
      valid: false,
      reason:
        'e-NCF inválido. Debe iniciar con "E", seguido de un tipo válido (31, 32, 33, 34, 41, 43, 44, 45, 46, 47) y 10 dígitos secuenciales.',
    };
  }

  const documentTypeCode = match[1]!;
  const sequenceNumber = Number(match[2]!);

  if (sequenceNumber <= 0) {
    return {
      valid: false,
      reason: 'El secuencial del e-NCF debe ser mayor que cero.',
    };
  }

  return {
    valid: true,
    series: 'E',
    documentTypeCode,
    sequenceNumber,
    normalized,
    isElectronic: true,
  };
}

export function validateNcfNumber(raw: string): FiscalSequenceParseResult {
  const normalized = normalizeFiscalSequence(raw);
  const match = NCF_REGEX.exec(normalized);

  if (!match) {
    return {
      valid: false,
      reason:
        'NCF serie B inválido. Debe iniciar con "B", seguido de un tipo válido (01-04, 11-17) y 8 dígitos secuenciales.',
    };
  }

  const documentTypeCode = match[1]!;
  const sequenceNumber = Number(match[2]!);

  if (sequenceNumber <= 0) {
    return {
      valid: false,
      reason: 'El secuencial del NCF debe ser mayor que cero.',
    };
  }

  return {
    valid: true,
    series: 'B',
    documentTypeCode,
    sequenceNumber,
    normalized,
    isElectronic: false,
  };
}

export function parseFiscalSequence(raw: string): FiscalSequenceParseResult {
  const normalized = normalizeFiscalSequence(raw);

  if (normalized.startsWith('E')) {
    return validateEcfNumber(normalized);
  }

  if (normalized.startsWith('B')) {
    return validateNcfNumber(normalized);
  }

  return {
    valid: false,
    reason: 'El comprobante debe iniciar con serie "E" (e-CF) o "B" (NCF).',
  };
}

export class DominicanFiscalSequenceValidator implements FiscalSequenceValidator {
  readonly countryCode = 'DO' as const;

  parseAndValidate(rawSequence: string): FiscalSequenceParseResult {
    return parseFiscalSequence(rawSequence);
  }
}
