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

export const customerFiscalClassificationEnum = pgEnum('customer_fiscal_classification', [
  'FINAL_CONSUMER',
  'CREDITO_FISCAL',
  'GUBERNAMENTAL',
  'REGIMEN_ESPECIAL',
  'EXPORTACION',
]);

export const itemTypeEnum = pgEnum('item_type', ['PRODUCT', 'SERVICE']);

export const taxCategoryEnum = pgEnum('tax_category', ['STANDARD', 'REDUCED', 'ZERO', 'EXEMPT']);

export const quoteStatusEnum = pgEnum('quote_status', [
  'DRAFT',
  'SENT',
  'ACCEPTED',
  'CONVERTED',
  'EXPIRED',
  'CANCELLED',
]);

export const invoiceStatusEnum = pgEnum('invoice_status', [
  'DRAFT',
  'ISSUED_PENDING_DGII',
  'ACCEPTED',
  'ACCEPTED_CONDITIONAL',
  'REJECTED',
  'VOIDED',
]);

export const ecfSubmissionStatusEnum = pgEnum('ecf_submission_status', [
  'QUEUED',
  'SUBMITTED',
  'ACCEPTED',
  'ACCEPTED_CONDITIONAL',
  'REJECTED',
  'FAILED',
]);

export const inventoryMovementTypeEnum = pgEnum('inventory_movement_type', [
  'PURCHASE_RECEIPT',
  'SALE_DISPATCH',
  'RETURN_IN',
  'RETURN_OUT',
  'TRANSFER_IN',
  'TRANSFER_OUT',
  'ADJUSTMENT_IN',
  'ADJUSTMENT_OUT',
]);

export const supplierTypeEnum = pgEnum('supplier_type', ['FORMAL', 'INFORMAL', 'FOREIGN']);

export const purchaseOrderStatusEnum = pgEnum('purchase_order_status', [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED',
]);

export const goodsReceiptStatusEnum = pgEnum('goods_receipt_status', ['POSTED', 'CANCELLED']);

export const supplierBillStatusEnum = pgEnum('supplier_bill_status', [
  'PENDING_MATCH',
  'APPROVED_FOR_PAYMENT',
  'MISMATCH_BLOCKED',
  'PAID',
  'CANCELLED',
]);

export const threeWayMatchStatusEnum = pgEnum('three_way_match_status', [
  'MATCHED',
  'UNRECEIVED',
  'QUANTITY_MISMATCH',
  'PRICE_MISMATCH',
]);

export const treasuryAccountTypeEnum = pgEnum('treasury_account_type', ['BANK', 'PETTY_CASH']);

export const paymentDirectionEnum = pgEnum('payment_direction', ['INCOMING', 'OUTGOING']);

export const paymentMethodEnum = pgEnum('payment_method', [
  'CASH',
  'BANK_TRANSFER_ACH',
  'BANK_TRANSFER_LBTR',
  'CHECK',
  'CARD',
  'AZUL',
  'CARDNET',
  'CREDIT_NOTE',
  'ADVANCE',
]);

export const paymentStatusEnum = pgEnum('payment_status', ['POSTED', 'VOIDED']);

export const paymentAllocationDocTypeEnum = pgEnum('payment_allocation_doc_type', [
  'INVOICE',
  'SUPPLIER_BILL',
  'CREDIT_NOTE',
  'ADVANCE',
]);

export const bankStatementFormatEnum = pgEnum('bank_statement_format', ['CSV', 'OFX']);

export const reconciliationStatusEnum = pgEnum('reconciliation_status', [
  'UNMATCHED',
  'MATCHED',
  'IGNORED',
]);

export const paymentGatewayProviderEnum = pgEnum('payment_gateway_provider', ['AZUL', 'CARDNET']);

export const employeeStatusEnum = pgEnum('employee_status', ['ACTIVE', 'ON_LEAVE', 'TERMINATED']);

export const payrollFrequencyEnum = pgEnum('payroll_frequency', ['BIWEEKLY', 'MONTHLY']);

export const payrollRunStatusEnum = pgEnum('payroll_run_status', [
  'DRAFT',
  'APPROVED',
  'PAID',
  'VOIDED',
]);

export const payrollNoveltyTypeEnum = pgEnum('payroll_novelty_type', [
  'BONUS',
  'OVERTIME',
  'COMMISSION',
  'LOAN_DEDUCTION',
  'ABSENCE',
  'VACATION',
  'OTHER_EARNING',
  'OTHER_DEDUCTION',
]);

export const laborNoveltyEventEnum = pgEnum('labor_novelty_event', [
  'HIRE',
  'SALARY_CHANGE',
  'TERMINATION',
]);

export const accountCategoryEnum = pgEnum('account_category', [
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'REVENUE',
  'EXPENSE',
]);

export const normalBalanceEnum = pgEnum('normal_balance', ['DEBIT', 'CREDIT']);

export const journalSourceTypeEnum = pgEnum('journal_source_type', [
  'MANUAL',
  'SALE',
  'PURCHASE',
  'PAYMENT',
  'INVENTORY',
  'PAYROLL',
  'POS',
]);

export const cashRegisterSessionStatusEnum = pgEnum('cash_register_session_status', [
  'OPEN',
  'CLOSED',
]);
