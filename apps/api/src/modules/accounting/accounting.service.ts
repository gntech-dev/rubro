import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  DO_STANDARD_CHART_OF_ACCOUNTS,
  buildPaymentJournalLines,
  buildPayrollJournalLines,
  buildPurchaseJournalLines,
  buildSaleJournalLines,
  computeGeneralLedger,
  computeIncomeStatement,
  computeTrialBalance,
  formatThermalTicket,
  validateBalancedJournalEntry,
  type JournalLineInput,
  type JournalSourceType,
} from '@rubro/core-domain';
import {
  autoPostPaymentSchema,
  autoPostPayrollSchema,
  autoPostPurchaseSchema,
  autoPostSaleSchema,
  closeCashRegisterSchema,
  createAccountSchema,
  createJournalEntrySchema,
  openCashRegisterSchema,
  posCheckoutSchema,
} from '@rubro/shared';
import Decimal from 'decimal.js';
import { randomUUID } from 'node:crypto';
import {
  Phase5StoreService,
  type PosCashSessionRecord,
  type PosReceiptRecord,
  type StoredAccountRecord,
  type StoredJournalEntryRecord,
} from '../store/phase5-store.service';

@Injectable()
export class AccountingService {
  constructor(
    @Inject(Phase5StoreService)
    private readonly store: Phase5StoreService,
  ) {}

  seedStandardAccounts(companyId: string): StoredAccountRecord[] {
    if (!companyId || companyId.trim().length === 0) {
      throw new BadRequestException('companyId es obligatorio.');
    }

    const created: StoredAccountRecord[] = [];
    const now = new Date().toISOString();

    for (const template of DO_STANDARD_CHART_OF_ACCOUNTS) {
      const existing = Array.from(this.store.accounts.values()).find(
        (a) => a.companyId === companyId && a.code === template.code,
      );
      if (existing) {
        created.push(existing);
        continue;
      }
      const record: StoredAccountRecord = {
        id: randomUUID(),
        companyId,
        code: template.code,
        name: template.name,
        category: template.category,
        normalBalance: template.normalBalance,
        isSystem: template.isSystem ?? true,
        isActive: true,
        createdAt: now,
      };
      this.store.accounts.set(record.id, record);
      created.push(record);
    }

    return created;
  }

  createAccount(rawBody: unknown): StoredAccountRecord {
    const parsed = createAccountSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Cuenta contable inválida', issues: parsed.error.issues });
    }
    const data = parsed.data;
    const dup = Array.from(this.store.accounts.values()).find(
      (a) => a.companyId === data.companyId && a.code === data.code,
    );
    if (dup) {
      throw new BadRequestException(`La cuenta ${data.code} ya existe para esta empresa.`);
    }
    const record: StoredAccountRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      code: data.code,
      name: data.name,
      category: data.category,
      normalBalance: data.normalBalance,
      isSystem: false,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    this.store.accounts.set(record.id, record);
    return record;
  }

  listAccounts(companyId?: string): StoredAccountRecord[] {
    const all = Array.from(this.store.accounts.values());
    const filtered = companyId ? all.filter((a) => a.companyId === companyId) : all;
    return filtered.sort((a, b) => a.code.localeCompare(b.code));
  }

  postJournalEntry(rawBody: unknown): StoredJournalEntryRecord {
    const parsed = createJournalEntrySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Asiento inválido', issues: parsed.error.issues });
    }
    const data = parsed.data;
    return this.persistEntry({
      companyId: data.companyId,
      entryDate: data.entryDate.slice(0, 10),
      sourceType: data.sourceType,
      referenceId: data.referenceId,
      description: data.description,
      lines: data.lines,
    });
  }

  listJournalEntries(companyId?: string): StoredJournalEntryRecord[] {
    return companyId
      ? this.store.journalEntries.filter((e) => e.companyId === companyId)
      : this.store.journalEntries;
  }

  autoPostSale(rawBody: unknown): StoredJournalEntryRecord {
    const parsed = autoPostSaleSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de venta inválidos', issues: parsed.error.issues });
    }
    const d = parsed.data;
    this.seedStandardAccounts(d.companyId);
    const lines = buildSaleJournalLines({
      subtotal: d.subtotal,
      taxTotal: d.taxTotal,
      isCash: d.isCash,
      cogsAmount: d.cogsAmount,
    });
    return this.persistEntry({
      companyId: d.companyId,
      entryDate: d.entryDate.slice(0, 10),
      sourceType: 'SALE',
      referenceId: d.referenceId,
      description: d.description,
      lines,
    });
  }

  autoPostPurchase(rawBody: unknown): StoredJournalEntryRecord {
    const parsed = autoPostPurchaseSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de compra inválidos', issues: parsed.error.issues });
    }
    const d = parsed.data;
    this.seedStandardAccounts(d.companyId);
    const lines = buildPurchaseJournalLines({
      subtotal: d.subtotal,
      taxTotal: d.taxTotal,
      itbisRetained: d.itbisRetained,
      isrRetained: d.isrRetained,
      toInventory: d.toInventory,
    });
    return this.persistEntry({
      companyId: d.companyId,
      entryDate: d.entryDate.slice(0, 10),
      sourceType: 'PURCHASE',
      referenceId: d.referenceId,
      description: d.description,
      lines,
    });
  }

  autoPostPayment(rawBody: unknown): StoredJournalEntryRecord {
    const parsed = autoPostPaymentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de pago inválidos', issues: parsed.error.issues });
    }
    const d = parsed.data;
    this.seedStandardAccounts(d.companyId);
    const lines = buildPaymentJournalLines({
      direction: d.direction,
      amount: d.amount,
      isCash: d.isCash,
    });
    return this.persistEntry({
      companyId: d.companyId,
      entryDate: d.entryDate.slice(0, 10),
      sourceType: 'PAYMENT',
      referenceId: d.referenceId,
      description: d.description,
      lines,
    });
  }

  autoPostPayroll(rawBody: unknown): StoredJournalEntryRecord {
    const parsed = autoPostPayrollSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de nómina inválidos', issues: parsed.error.issues });
    }
    const d = parsed.data;
    this.seedStandardAccounts(d.companyId);
    const lines = buildPayrollJournalLines({
      grossTotal: d.grossTotal,
      employeeTssTotal: d.employeeTssTotal,
      isrWithheldTotal: d.isrWithheldTotal,
      employerTssTotal: d.employerTssTotal,
    });
    return this.persistEntry({
      companyId: d.companyId,
      entryDate: d.entryDate.slice(0, 10),
      sourceType: 'PAYROLL',
      referenceId: d.referenceId,
      description: d.description,
      lines,
    });
  }

  getGeneralLedger(companyId: string, accountCode?: string) {
    const accounts = this.listAccounts(companyId);
    const entries = this.listJournalEntries(companyId);
    return computeGeneralLedger(accounts, entries, accountCode);
  }

  getTrialBalance(companyId: string) {
    return computeTrialBalance(this.listAccounts(companyId), this.listJournalEntries(companyId));
  }

  getIncomeStatement(companyId: string) {
    return computeIncomeStatement(this.listAccounts(companyId), this.listJournalEntries(companyId));
  }

  openPosSession(rawBody: unknown): PosCashSessionRecord {
    const parsed = openCashRegisterSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Apertura de caja inválida', issues: parsed.error.issues });
    }
    const d = parsed.data;
    this.seedStandardAccounts(d.companyId);
    const opening = new Decimal(d.openingCashDop).toFixed(4);
    const session: PosCashSessionRecord = {
      id: randomUUID(),
      companyId: d.companyId,
      registerCode: d.registerCode,
      cashierName: d.cashierName,
      status: 'OPEN',
      openingCashDop: opening,
      cashSalesDop: '0.0000',
      expectedCashDop: opening,
      openedAt: new Date().toISOString(),
    };
    this.store.posSessions.set(session.id, session);
    return session;
  }

  posCheckout(rawBody: unknown): PosReceiptRecord {
    const parsed = posCheckoutSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Checkout POS inválido', issues: parsed.error.issues });
    }
    const d = parsed.data;
    const session = this.store.posSessions.get(d.sessionId);
    if (!session || session.companyId !== d.companyId) {
      throw new NotFoundException('Sesión de caja POS no encontrada.');
    }
    if (session.status !== 'OPEN') {
      throw new BadRequestException('La sesión de caja POS ya está cerrada.');
    }

    let subtotal = new Decimal(0);
    let taxTotal = new Decimal(0);
    const computedItems = d.items.map((item) => {
      const qty = new Decimal(item.quantity);
      const price = new Decimal(item.unitPrice);
      const lineSub = qty.times(price).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      const lineTax = lineSub
        .times(item.taxRatePercent)
        .dividedBy(100)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      subtotal = subtotal.plus(lineSub);
      taxTotal = taxTotal.plus(lineTax);
      return {
        sku: item.sku,
        name: item.name,
        quantity: qty.toString(),
        unitPrice: price.toFixed(2),
        taxRatePercent: item.taxRatePercent,
        lineTotal: lineSub.toFixed(2),
      };
    });

    const grandTotal = subtotal.plus(taxTotal);
    const tendered = new Decimal(d.amountTendered);
    if (d.paymentMethod === 'CASH' && tendered.lessThan(grandTotal)) {
      throw new BadRequestException(
        `El efectivo recibido (${tendered.toFixed(2)}) es menor al total (${grandTotal.toFixed(2)}).`,
      );
    }
    const change = d.paymentMethod === 'CASH' ? tendered.minus(grandTotal) : new Decimal(0);

    const now = new Date().toISOString();
    const receiptNumber = this.store.nextReceiptNumber();

    const journalEntry = this.persistEntry({
      companyId: d.companyId,
      entryDate: now.slice(0, 10),
      sourceType: 'POS',
      referenceId: receiptNumber,
      description: `Venta POS ${receiptNumber}`,
      lines: buildSaleJournalLines({
        subtotal: subtotal.toFixed(4),
        taxTotal: taxTotal.toFixed(4),
        isCash: d.paymentMethod === 'CASH',
      }),
    });

    if (d.paymentMethod === 'CASH') {
      const nextCashSales = new Decimal(session.cashSalesDop).plus(grandTotal);
      session.cashSalesDop = nextCashSales.toFixed(4);
      session.expectedCashDop = new Decimal(session.openingCashDop).plus(nextCashSales).toFixed(4);
    }

    const ticketBase = {
      companyName: d.companyName,
      rnc: d.rnc,
      receiptNumber,
      date: now,
      items: computedItems,
      subtotal: subtotal.toFixed(2),
      taxTotal: taxTotal.toFixed(2),
      grandTotal: grandTotal.toFixed(2),
      tendered: tendered.toFixed(2),
      change: change.toFixed(2),
    };

    const receipt: PosReceiptRecord = {
      id: randomUUID(),
      companyId: d.companyId,
      sessionId: session.id,
      receiptNumber,
      paymentMethod: d.paymentMethod,
      subtotal: subtotal.toFixed(4),
      taxTotal: taxTotal.toFixed(4),
      grandTotal: grandTotal.toFixed(4),
      amountTendered: tendered.toFixed(4),
      changeAmount: change.toFixed(4),
      items: computedItems,
      ticket58mm: formatThermalTicket({ ...ticketBase, width: '58mm' }),
      ticket80mm: formatThermalTicket({ ...ticketBase, width: '80mm' }),
      journalEntryId: journalEntry.id,
      createdAt: now,
    };

    this.store.posReceipts.set(receipt.id, receipt);
    return receipt;
  }

  closePosSession(sessionId: string, rawBody: unknown): PosCashSessionRecord {
    const session = this.store.posSessions.get(sessionId);
    if (!session) {
      throw new NotFoundException('Sesión de caja POS no encontrada.');
    }
    if (session.status !== 'OPEN') {
      throw new BadRequestException('La sesión de caja POS ya está cerrada.');
    }
    const parsed = closeCashRegisterSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Cierre de caja inválido', issues: parsed.error.issues });
    }
    const counted = new Decimal(parsed.data.countedCashDop);
    const expected = new Decimal(session.expectedCashDop);
    const diff = counted.minus(expected);

    session.countedCashDop = counted.toFixed(4);
    session.differenceDop = diff.toFixed(4);
    session.notes = parsed.data.notes;
    session.status = 'CLOSED';
    session.closedAt = new Date().toISOString();
    return session;
  }

  private persistEntry(input: {
    companyId: string;
    entryDate: string;
    sourceType: JournalSourceType;
    referenceId?: string;
    description: string;
    lines: JournalLineInput[];
  }): StoredJournalEntryRecord {
    const validation = validateBalancedJournalEntry(input.lines);
    if (!validation.isValid) {
      throw new BadRequestException({
        title: 'Asiento contable desbalanceado',
        errors: validation.errors,
      });
    }

    const companyCodes = new Set(
      this.listAccounts(input.companyId).map((a) => a.code),
    );
    for (const line of input.lines) {
      if (!companyCodes.has(line.accountCode)) {
        throw new BadRequestException(
          `La cuenta ${line.accountCode} no existe en el catálogo contable de la empresa.`,
        );
      }
    }

    const record: StoredJournalEntryRecord = {
      id: randomUUID(),
      companyId: input.companyId,
      entryNumber: this.store.nextEntryNumber(),
      entryDate: input.entryDate,
      sourceType: input.sourceType,
      referenceId: input.referenceId,
      description: input.description,
      lines: input.lines,
      totalDebit: validation.totalDebits,
      totalCredit: validation.totalCredits,
      createdAt: new Date().toISOString(),
    };
    this.store.journalEntries.push(record);
    return record;
  }
}
