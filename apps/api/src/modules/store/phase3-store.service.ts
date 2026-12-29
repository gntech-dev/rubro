import { Injectable } from '@nestjs/common';
import type { CurrencyCode, PaymentDirection, PaymentMethod } from '@rubro/core-domain';
import type { DgiiExpenseType606, DgiiVoidReasonCode } from '@rubro/locale-do';

export interface TreasuryAccountRecord {
  id: string;
  companyId: string;
  code: string;
  name: string;
  accountType: 'BANK' | 'PETTY_CASH';
  bankName?: string;
  accountNumberMasked?: string;
  currency: CurrencyCode;
  currentBalance: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAllocationRecord {
  documentType: 'INVOICE' | 'SUPPLIER_BILL' | 'CREDIT_NOTE' | 'ADVANCE';
  documentId: string;
  amountApplied: string;
  fxDifferenceDop: string;
}

export interface PaymentRecord {
  id: string;
  companyId: string;
  treasuryAccountId: string;
  paymentNumber: string;
  direction: PaymentDirection;
  counterpartyId?: string;
  method: PaymentMethod;
  status: 'POSTED' | 'VOIDED';
  currency: CurrencyCode;
  exchangeRate: string;
  amount: string;
  baseAmountDop: string;
  fxDifferenceDop: string;
  isAdvance: boolean;
  paymentDate: string;
  reference?: string;
  notes?: string;
  allocations: PaymentAllocationRecord[];
  createdAt: string;
}

export interface BankStatementRecord {
  id: string;
  companyId: string;
  treasuryAccountId: string;
  format: 'CSV' | 'OFX';
  periodLabel: string;
  totalLines: number;
  matchedLines: number;
  importedAt: string;
}

export interface PaymentGatewayIntentRecord {
  id: string;
  companyId: string;
  invoiceId: string;
  provider: 'AZUL' | 'CARDNET';
  orderNumber: string;
  currency: CurrencyCode;
  amount: string;
  status: 'PENDING' | 'AUTHORIZED' | 'FAILED';
  checkoutUrl: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SpecialFiscalDocumentRecord {
  id: string;
  companyId: string;
  documentType: 'E41' | 'E43';
  eNcf: string;
  expenseType606: DgiiExpenseType606;
  supplierId?: string;
  vendorName?: string;
  vendorTaxId?: string;
  currency: CurrencyCode;
  exchangeRate: string;
  subtotal: string;
  itbisTotal: string;
  itbisRetained: string;
  isrRetained: string;
  grandTotal: string;
  netPayable: string;
  xmlPayload: string;
  issueDate: string;
  notes?: string;
  createdAt: string;
}

export interface FiscalVoidRecord {
  id: string;
  companyId: string;
  documentType: string;
  ncf: string;
  voidDate: string;
  voidReasonCode: DgiiVoidReasonCode;
  notes?: string;
  createdAt: string;
}

export interface ForeignPaymentRecord {
  id: string;
  companyId: string;
  supplierId?: string;
  beneficiaryName: string;
  beneficiaryTaxId?: string;
  countryIso3: string;
  serviceType: string;
  paymentDate: string;
  currency: CurrencyCode;
  exchangeRate: string;
  grossAmount: string;
  grossAmountDop: string;
  isrRetentionRatePercent: string;
  isrRetainedDop: string;
  netAmountDop: string;
  e47Number?: string;
  createdAt: string;
}

@Injectable()
export class Phase3StoreService {
  readonly treasuryAccounts = new Map<string, TreasuryAccountRecord>();
  readonly payments = new Map<string, PaymentRecord>();
  readonly bankStatements = new Map<string, BankStatementRecord>();
  readonly gatewayIntents = new Map<string, PaymentGatewayIntentRecord>();
  readonly specialFiscalDocs = new Map<string, SpecialFiscalDocumentRecord>();
  readonly fiscalVoids = new Map<string, FiscalVoidRecord>();
  readonly foreignPayments = new Map<string, ForeignPaymentRecord>();

  private paymentSeq = 0;

  nextPaymentNumber(): string {
    this.paymentSeq += 1;
    return `PAG-${String(this.paymentSeq).padStart(6, '0')}`;
  }

  clear(): void {
    this.treasuryAccounts.clear();
    this.payments.clear();
    this.bankStatements.clear();
    this.gatewayIntents.clear();
    this.specialFiscalDocs.clear();
    this.fiscalVoids.clear();
    this.foreignPayments.clear();
    this.paymentSeq = 0;
  }
}
