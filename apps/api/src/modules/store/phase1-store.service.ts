import { Injectable } from '@nestjs/common';
import type { CurrencyCode } from '@rubro/core-domain';
import type { TaxRateCategory } from '@rubro/fiscal-engine';
import type { AllocatableDocumentType } from '@rubro/database';

export interface CustomerRecord {
  id: string;
  companyId: string;
  legalName: string;
  tradeName?: string;
  taxId?: string;
  taxIdKind?: 'RNC' | 'CEDULA';
  fiscalClassification:
    | 'FINAL_CONSUMER'
    | 'CREDITO_FISCAL'
    | 'GUBERNAMENTAL'
    | 'REGIMEN_ESPECIAL'
    | 'EXPORTACION';
  defaultEcfType: 'E31' | 'E32' | 'E44' | 'E45' | 'E46';
  email?: string;
  phone?: string;
  address?: string;
  creditLimit: string;
  creditDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ItemRecord {
  id: string;
  companyId: string;
  sku: string;
  barcode?: string;
  name: string;
  description?: string;
  category?: string;
  imageUrl?: string;
  itemType: 'PRODUCT' | 'SERVICE';
  unitOfMeasure: string;
  unitPrice: string;
  referenceCost: string;
  taxCategory: TaxRateCategory;
  priceIncludesTax: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredCertificateRecord {
  id: string;
  companyId: string;
  alias: string;
  subjectCn: string;
  encryptedPfx: string;
  ivHex: string;
  authTagHex: string;
  encryptedPassphrase: string;
  passphraseIvHex: string;
  passphraseAuthTagHex: string;
  fingerprintSha256: string;
  validFrom: string;
  validTo: string;
  isActive: boolean;
  createdAt: string;
}

export interface FiscalSequenceRecord {
  id: string;
  companyId: string;
  documentType: AllocatableDocumentType;
  startNumber: number;
  endNumber: number;
  currentNumber: number;
  authorizationNumber?: string;
  alertThreshold: number;
  expiresAt: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ComputedSalesLine {
  lineNumber: number;
  itemId?: string;
  name: string;
  description?: string;
  itemType: 'PRODUCT' | 'SERVICE';
  quantity: string;
  unitPrice: string;
  discountRatePercent: string;
  discountAmount: string;
  taxCategory: TaxRateCategory;
  taxRatePercent: string;
  taxableAmount: string;
  taxAmount: string;
  lineTotal: string;
}

export interface QuoteRecord {
  id: string;
  companyId: string;
  customerId: string;
  quoteNumber: string;
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'CONVERTED' | 'EXPIRED' | 'CANCELLED';
  currency: CurrencyCode;
  validUntil?: string;
  notes?: string;
  lines: ComputedSalesLine[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  grandTotal: string;
  convertedInvoiceId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceRecord {
  id: string;
  companyId: string;
  customerId?: string;
  documentType: 'E31' | 'E32' | 'E33' | 'E34' | 'B01' | 'B02' | 'B03' | 'B04' | 'B14' | 'B15';
  eNcf: string;
  sequenceExpiresAt?: string;
  isElectronic: boolean;
  status: 'ISSUED_PENDING_DGII' | 'ACCEPTED' | 'ACCEPTED_CONDITIONAL' | 'REJECTED' | 'VOIDED';
  currency: CurrencyCode;
  exchangeRate: string;
  paymentType: '1' | '2' | '3';
  referenceInvoiceId?: string;
  referenceENcf?: string;
  modificationCode?: '1' | '2' | '3' | '4' | '5';
  modificationReason?: string;
  emitterRnc: string;
  emitterLegalName: string;
  buyerTaxId?: string;
  buyerLegalName?: string;
  buyerEmail?: string;
  lines: ComputedSalesLine[];
  subtotal: string;
  discountTotal: string;
  taxableBase18: string;
  taxableBase16: string;
  exemptAmount: string;
  itbis18: string;
  itbis16: string;
  taxTotal: string;
  grandTotal: string;
  securityCode: string;
  qrUrl: string;
  xml: string;
  issueDate: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Repositorio en memoria para desarrollo y pruebas de integración sin PostgreSQL activo.
 * Las firmas y estructuras reflejan exactamente el esquema Drizzle de @rubro/database.
 */
@Injectable()
export class Phase1StoreService {
  readonly customers = new Map<string, CustomerRecord>();
  readonly items = new Map<string, ItemRecord>();
  readonly certificates = new Map<string, StoredCertificateRecord>();
  readonly sequences = new Map<string, FiscalSequenceRecord>();
  readonly quotes = new Map<string, QuoteRecord>();
  readonly invoices = new Map<string, InvoiceRecord>();

  quoteCounter = 0;

  nextQuoteNumber(): string {
    this.quoteCounter += 1;
    return `COT-${String(this.quoteCounter).padStart(6, '0')}`;
  }
}
