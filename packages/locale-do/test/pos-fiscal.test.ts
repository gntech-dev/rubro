import { expect, it } from 'vitest';
import { posDocumentType } from '../src/index.js';

it('maps the four domestic POS choices to both DGII series', () => {
  const kinds = ['CONSUMPTION', 'CREDIT', 'SPECIAL', 'GOVERNMENT'] as const;
  expect(kinds.map(k => posDocumentType(k, false))).toEqual(['B02', 'B01', 'B14', 'B15']);
  expect(kinds.map(k => posDocumentType(k, true))).toEqual(['E32', 'E31', 'E44', 'E45']);
});
