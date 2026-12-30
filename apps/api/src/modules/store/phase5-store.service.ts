import { Injectable } from '@nestjs/common';
import type { ChartAccount, JournalEntryInput, JournalSourceType } from '@rubro/core-domain';

export interface StoredAccountRecord extends ChartAccount {
  id: string;
  companyId: string;
  isActive: boolean;
  createdAt: string;
}

export interface StoredJournalEntryRecord extends JournalEntryInput {
  id: string;
  companyId: string;
  sourceType: JournalSourceType;
  referenceId?: string;
  totalDebit: string;
  totalCredit: string;
  createdAt: string;
}

export interface PosCashSessionRecord {
  id: string;
  companyId: string;
  registerCode: string;
  cashierName: string;
  status: 'OPEN' | 'CLOSED';
  openingCashDop: string;
  cashSalesDop: string;
  expectedCashDop: string;
  countedCashDop?: string;
  differenceDop?: string;
  notes?: string;
  openedAt: string;
  closedAt?: string;
  salesByMethod?: { CASH: string; CARD: string; TRANSFER: string };
  receiptCount?: number;
}

export interface PosReceiptRecord {
  id: string;
  companyId: string;
  sessionId: string;
  customerId?: string | null;
  customerName?: string | null;
  customerTaxId?: string | null;
  discountTotal?: string;
  discountReason?: string | null;
  discountAuthorizedBy?: string | null;
  discountAuthorizedByName?: string | null;
  receiptNumber: string;
  paymentMethod: 'CASH' | 'CARD' | 'TRANSFER' | 'MIXED';
  payments?: Array<{ method: 'CASH' | 'CARD' | 'TRANSFER'; amount: string }>;
  subtotal: string;
  taxTotal: string;
  grandTotal: string;
  amountTendered: string;
  changeAmount: string;
  items: Array<{
    sku?: string;
    name: string;
    quantity: string;
    unitPrice: string;
    discountAmount?: string;
    taxRatePercent: string;
    lineTotal: string;
  }>;
  ticket58mm: string;
  ticket80mm: string;
  journalEntryId: string;
  createdAt: string;
}

@Injectable()
export class Phase5StoreService {
  readonly accounts = new Map<string, StoredAccountRecord>();
  readonly journalEntries: StoredJournalEntryRecord[] = [];
  readonly posOwners = new Map<string, string>();
  readonly posSessions = new Map<string, PosCashSessionRecord>();
  readonly posReceipts = new Map<string, PosReceiptRecord>();

  private entrySeq = 0;
  private receiptSeq = 0;

  nextEntryNumber(): string {
    this.entrySeq += 1;
    return `AS-${String(this.entrySeq).padStart(6, '0')}`;
  }

  nextReceiptNumber(): string {
    this.receiptSeq += 1;
    return `POS-${String(this.receiptSeq).padStart(6, '0')}`;
  }

  clear(): void {
    this.accounts.clear();
    this.journalEntries.length = 0;
    this.posOwners.clear();
    this.posSessions.clear();
    this.posReceipts.clear();
    this.entrySeq = 0;
    this.receiptSeq = 0;
  }
}
