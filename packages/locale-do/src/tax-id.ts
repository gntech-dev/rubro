import type { TaxIdValidationResult, TaxIdValidator } from '@rubro/fiscal-engine';

const RNC_WEIGHTS = [7, 9, 8, 6, 5, 4, 3, 2] as const;
const CEDULA_WEIGHTS = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2] as const;

export function normalizeDominicanId(raw: string): string {
  return raw.replace(/[\s-]+/g, '').trim();
}

export function formatRnc(digits: string): string {
  const clean = normalizeDominicanId(digits);
  if (clean.length !== 9) {
    return clean;
  }
  return `${clean.slice(0, 1)}-${clean.slice(1, 3)}-${clean.slice(3, 8)}-${clean.slice(8)}`;
}

export function formatCedula(digits: string): string {
  const clean = normalizeDominicanId(digits);
  if (clean.length !== 11) {
    return clean;
  }
  return `${clean.slice(0, 3)}-${clean.slice(3, 10)}-${clean.slice(10)}`;
}

/**
 * Valida RNC de 9 dígitos mediante algoritmo oficial DGII Módulo 11.
 */
export function validateRnc(raw: string): TaxIdValidationResult {
  const normalized = normalizeDominicanId(raw);

  if (!/^\d{9}$/.test(normalized)) {
    return {
      valid: false,
      reason: 'El RNC debe contener exactamente 9 dígitos numéricos.',
    };
  }

  if (normalized === '000000000') {
    return {
      valid: false,
      reason: 'El RNC no puede estar compuesto únicamente por ceros.',
    };
  }

  let sum = 0;
  for (let i = 0; i < 8; i += 1) {
    const digit = Number(normalized[i]);
    const weight = RNC_WEIGHTS[i]!;
    sum += digit * weight;
  }

  const remainder = sum % 11;
  let expectedCheckDigit: number;
  if (remainder === 0) {
    expectedCheckDigit = 2;
  } else if (remainder === 1) {
    expectedCheckDigit = 1;
  } else {
    expectedCheckDigit = 11 - remainder;
  }

  const actualCheckDigit = Number(normalized[8]);
  if (actualCheckDigit !== expectedCheckDigit) {
    return {
      valid: false,
      kind: 'RNC',
      normalized,
      reason: `Dígito verificador de RNC inválido (esperado ${expectedCheckDigit}, recibido ${actualCheckDigit}).`,
    };
  }

  return {
    valid: true,
    kind: 'RNC',
    normalized,
    formatted: formatRnc(normalized),
  };
}

/**
 * Valida Cédula de Identidad y Electoral de 11 dígitos mediante algoritmo Luhn (Módulo 10) de la JCE.
 */
export function validateCedula(raw: string): TaxIdValidationResult {
  const normalized = normalizeDominicanId(raw);

  if (!/^\d{11}$/.test(normalized)) {
    return {
      valid: false,
      reason: 'La Cédula debe contener exactamente 11 dígitos numéricos.',
    };
  }

  if (normalized === '00000000000') {
    return {
      valid: false,
      reason: 'La Cédula no puede estar compuesta únicamente por ceros.',
    };
  }

  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    const digit = Number(normalized[i]);
    const weight = CEDULA_WEIGHTS[i]!;
    let product = digit * weight;
    if (product > 9) {
      product -= 9;
    }
    sum += product;
  }

  const expectedCheckDigit = (10 - (sum % 10)) % 10;
  const actualCheckDigit = Number(normalized[10]);

  if (actualCheckDigit !== expectedCheckDigit) {
    return {
      valid: false,
      kind: 'CEDULA',
      normalized,
      reason: `Dígito verificador de Cédula inválido (esperado ${expectedCheckDigit}, recibido ${actualCheckDigit}).`,
    };
  }

  return {
    valid: true,
    kind: 'CEDULA',
    normalized,
    formatted: formatCedula(normalized),
  };
}

/**
 * Valida RNC (9 dígitos) o Cédula (11 dígitos) en República Dominicana.
 */
export function validateDominicanTaxId(raw: string): TaxIdValidationResult {
  const normalized = normalizeDominicanId(raw);

  if (normalized.length === 9) {
    return validateRnc(normalized);
  }

  if (normalized.length === 11) {
    return validateCedula(normalized);
  }

  return {
    valid: false,
    reason: 'La identificación fiscal dominicana debe tener 9 dígitos (RNC) u 11 dígitos (Cédula).',
  };
}

export class DominicanTaxIdValidator implements TaxIdValidator {
  readonly countryCode = 'DO' as const;

  validate(rawValue: string): TaxIdValidationResult {
    return validateDominicanTaxId(rawValue);
  }
}
