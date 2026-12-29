import {
  boolean,
  date,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  bankStatementFormatEnum,
  currencyCodeEnum,
  fiscalDocumentTypeEnum,
  paymentAllocationDocTypeEnum,
  paymentDirectionEnum,
  paymentGatewayProviderEnum,
  paymentMethodEnum,
  paymentStatusEnum,
  reconciliationStatusEnum,
  treasuryAccountTypeEnum,
} from './enums.js';
import { companies } from './identity.js';
import { invoices } from './sales.js';
import { suppliers } from './suppliers.js';

export const treasuryAccounts = pgTable(
  'treasury_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 32 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    accountType: treasuryAccountTypeEnum('account_type').notNull(),
    bankName: varchar('bank_name', { length: 120 }),
    accountNumberMasked: varchar('account_number_masked', { length: 32 }),
    currency: currencyCodeEnum('currency').notNull().default('DOP'),
    currentBalance: numeric('current_balance', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('treasury_accounts_company_code_uq').on(table.companyId, table.code)],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    treasuryAccountId: uuid('treasury_account_id')
      .notNull()
      .references(() => treasuryAccounts.id, { onDelete: 'restrict' }),
    paymentNumber: varchar('payment_number', { length: 32 }).notNull(),
    direction: paymentDirectionEnum('direction').notNull(),
    counterpartyId: uuid('counterparty_id'),
    method: paymentMethodEnum('method').notNull(),
    status: paymentStatusEnum('status').notNull().default('POSTED'),
    currency: currencyCodeEnum('currency').notNull().default('DOP'),
    exchangeRate: numeric('exchange_rate', { precision: 18, scale: 4 })
      .notNull()
      .default('1.0000'),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    baseAmountDop: numeric('base_amount_dop', { precision: 18, scale: 4 }).notNull(),
    fxDifferenceDop: numeric('fx_difference_dop', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    isAdvance: boolean('is_advance').notNull().default(false),
    paymentDate: date('payment_date').notNull(),
    reference: varchar('reference', { length: 80 }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payments_company_number_uq').on(table.companyId, table.paymentNumber),
    index('payments_company_date_idx').on(table.companyId, table.paymentDate),
  ],
);

export const paymentAllocations = pgTable(
  'payment_allocations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'cascade' }),
    documentType: paymentAllocationDocTypeEnum('document_type').notNull(),
    documentId: uuid('document_id').notNull(),
    amountApplied: numeric('amount_applied', { precision: 18, scale: 4 }).notNull(),
    fxDifferenceDop: numeric('fx_difference_dop', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('payment_allocations_payment_idx').on(table.paymentId)],
);

export const bankStatements = pgTable(
  'bank_statements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    treasuryAccountId: uuid('treasury_account_id')
      .notNull()
      .references(() => treasuryAccounts.id, { onDelete: 'cascade' }),
    format: bankStatementFormatEnum('format').notNull(),
    periodLabel: varchar('period_label', { length: 32 }).notNull(),
    totalLines: numeric('total_lines', { precision: 18, scale: 0 }).notNull().default('0'),
    matchedLines: numeric('matched_lines', { precision: 18, scale: 0 }).notNull().default('0'),
    importedAt: timestamp('imported_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('bank_statements_account_idx').on(table.treasuryAccountId)],
);

export const bankStatementLines = pgTable(
  'bank_statement_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    statementId: uuid('statement_id')
      .notNull()
      .references(() => bankStatements.id, { onDelete: 'cascade' }),
    externalId: varchar('external_id', { length: 80 }).notNull(),
    transactionDate: date('transaction_date').notNull(),
    reference: varchar('reference', { length: 80 }).notNull().default(''),
    description: text('description').notNull().default(''),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    status: reconciliationStatusEnum('status').notNull().default('UNMATCHED'),
    matchedPaymentId: uuid('matched_payment_id').references(() => payments.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [index('bank_statement_lines_stmt_idx').on(table.statementId)],
);

export const paymentGatewayIntents = pgTable(
  'payment_gateway_intents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    provider: paymentGatewayProviderEnum('provider').notNull(),
    orderNumber: varchar('order_number', { length: 64 }).notNull(),
    currency: currencyCodeEnum('currency').notNull().default('DOP'),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('PENDING'),
    checkoutUrl: text('checkout_url').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('gateway_intents_company_order_uq').on(
      table.companyId,
      table.provider,
      table.orderNumber,
    ),
  ],
);

export const specialFiscalDocuments = pgTable(
  'special_fiscal_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    documentType: fiscalDocumentTypeEnum('document_type').notNull(),
    eNcf: varchar('e_ncf', { length: 13 }).notNull(),
    expenseType606: varchar('expense_type_606', { length: 2 }).notNull(),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    vendorName: varchar('vendor_name', { length: 160 }),
    vendorTaxId: varchar('vendor_tax_id', { length: 20 }),
    currency: currencyCodeEnum('currency').notNull().default('DOP'),
    exchangeRate: numeric('exchange_rate', { precision: 18, scale: 4 })
      .notNull()
      .default('1.0000'),
    subtotal: numeric('subtotal', { precision: 18, scale: 4 }).notNull(),
    itbisTotal: numeric('itbis_total', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    itbisRetained: numeric('itbis_retained', { precision: 18, scale: 4 })
      .notNull()
      .default('0.0000'),
    isrRetained: numeric('isr_retained', { precision: 18, scale: 4 }).notNull().default('0.0000'),
    grandTotal: numeric('grand_total', { precision: 18, scale: 4 }).notNull(),
    netPayable: numeric('net_payable', { precision: 18, scale: 4 }).notNull(),
    xmlPayload: text('xml_payload').notNull(),
    issueDate: date('issue_date').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('special_fiscal_docs_company_encf_uq').on(table.companyId, table.eNcf)],
);

export const fiscalVoidRecords = pgTable(
  'fiscal_void_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    documentType: varchar('document_type', { length: 4 }).notNull(),
    ncf: varchar('ncf', { length: 13 }).notNull(),
    voidDate: date('void_date').notNull(),
    voidReasonCode: varchar('void_reason_code', { length: 2 }).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('fiscal_voids_company_ncf_uq').on(table.companyId, table.ncf)],
);

export const foreignPaymentRecords = pgTable(
  'foreign_payment_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    beneficiaryName: varchar('beneficiary_name', { length: 160 }).notNull(),
    beneficiaryTaxId: varchar('beneficiary_tax_id', { length: 40 }),
    countryIso3: varchar('country_iso3', { length: 3 }).notNull(),
    serviceType: varchar('service_type', { length: 120 }).notNull(),
    paymentDate: date('payment_date').notNull(),
    currency: currencyCodeEnum('currency').notNull().default('USD'),
    exchangeRate: numeric('exchange_rate', { precision: 18, scale: 4 })
      .notNull()
      .default('60.0000'),
    grossAmount: numeric('gross_amount', { precision: 18, scale: 4 }).notNull(),
    grossAmountDop: numeric('gross_amount_dop', { precision: 18, scale: 4 }).notNull(),
    isrRetentionRatePercent: numeric('isr_retention_rate_percent', { precision: 18, scale: 4 })
      .notNull()
      .default('27.0000'),
    isrRetainedDop: numeric('isr_retained_dop', { precision: 18, scale: 4 }).notNull(),
    netAmountDop: numeric('net_amount_dop', { precision: 18, scale: 4 }).notNull(),
    e47Number: varchar('e47_number', { length: 13 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('foreign_payments_company_date_idx').on(table.companyId, table.paymentDate)],
);
