import { pgEnum } from 'drizzle-orm/pg-core';

export const currencyCodeEnum = pgEnum('currency_code', ['DOP', 'USD']);

export const companyRoleEnum = pgEnum('company_role', [
  'OWNER',
  'ADMIN',
  'ACCOUNTANT',
  'SALES',
  'WAREHOUSE',
  'HR',
  'CASHIER',
]);

export const taxRegimeEnum = pgEnum('tax_regime', [
  'ORDINARIO',
  'RST_INGRESOS',
  'RST_COMPRAS',
  'EXENTO',
]);

export const fiscalDocumentTypeEnum = pgEnum('fiscal_document_type', [
  'E31',
  'E32',
  'E33',
  'E34',
  'E41',
  'E43',
  'E44',
  'E45',
  'E46',
  'E47',
  'B01',
  'B02',
  'B03',
  'B04',
  'B11',
  'B13',
  'B14',
  'B15',
  'B16',
  'B17',
]);

export const auditActionEnum = pgEnum('audit_action', [
  'CREATE',
  'UPDATE',
  'DELETE',
  'ISSUE',
  'VOID',
  'PAY',
  'APPROVE',
  'LOGIN',
]);
