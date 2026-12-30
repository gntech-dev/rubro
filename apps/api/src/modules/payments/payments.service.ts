import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  computeAgingReport,
  computeExchangeDifference,
  matchBankStatementLines,
  parseBankStatementCsv,
  parseBankStatementOfx,
} from '@rubro/core-domain';
import {
  createTreasuryAccountSchema,
  gatewayPaymentIntentSchema,
  importBankStatementSchema,
  recordPaymentSchema,
} from '@rubro/shared';
import Decimal from 'decimal.js';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import { Phase1StoreService } from '../store/phase1-store.service';
import { Phase2StoreService } from '../store/phase2-store.service';
import {
  Phase3StoreService,
  type PaymentAllocationRecord,
  type PaymentGatewayIntentRecord,
  type PaymentRecord,
  type TreasuryAccountRecord,
} from '../store/phase3-store.service';
import {
  AzulGatewayAdapter,
  CardnetGatewayAdapter,
  type DominicanPaymentGatewayAdapter,
} from './payment-gateway.adapter';

@Injectable()
export class PaymentsService {
  private readonly gateways: Record<'AZUL' | 'CARDNET', DominicanPaymentGatewayAdapter>;

  constructor(
    @Inject(Phase1StoreService)
    private readonly phase1Store: Phase1StoreService,
    @Inject(Phase2StoreService)
    private readonly phase2Store: Phase2StoreService,
    @Inject(Phase3StoreService)
    private readonly phase3Store: Phase3StoreService,
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
  ) {
    this.gateways = {
      AZUL: new AzulGatewayAdapter(),
      CARDNET: new CardnetGatewayAdapter(),
    };
  }

  async createAccount(rawBody: unknown): Promise<TreasuryAccountRecord> {
    const parsed = createTreasuryAccountSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Cuenta de tesorería inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const dup = await repos.treasuryAccounts.findByCode(companyId, data.code);
      if (dup) {
        throw new BadRequestException(`Ya existe la cuenta ${data.code} para esta empresa.`);
      }
      const row = await repos.treasuryAccounts.create({
        companyId,
        code: data.code,
        name: data.name,
        accountType: data.accountType,
        bankName: data.bankName ?? null,
        accountNumberMasked: data.accountNumberMasked ?? null,
        currency: data.currency,
        currentBalance: new Decimal(data.openingBalance).toFixed(4),
        isActive: true,
      });
      const record: TreasuryAccountRecord = {
        id: row.id,
        companyId: row.companyId,
        code: row.code,
        name: row.name,
        accountType: row.accountType,
        bankName: row.bankName ?? undefined,
        accountNumberMasked: row.accountNumberMasked ?? undefined,
        currency: row.currency,
        currentBalance: new Decimal(row.currentBalance).toFixed(4),
        isActive: row.isActive,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
      this.phase3Store.treasuryAccounts.set(record.id, record);
      return record;
    }

    const duplicate = Array.from(this.phase3Store.treasuryAccounts.values()).find(
      (acc) => acc.companyId === data.companyId && acc.code === data.code,
    );
    if (duplicate) {
      throw new BadRequestException(`Ya existe la cuenta ${data.code} para esta empresa.`);
    }

    const now = new Date().toISOString();
    const record: TreasuryAccountRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      code: data.code,
      name: data.name,
      accountType: data.accountType,
      bankName: data.bankName,
      accountNumberMasked: data.accountNumberMasked,
      currency: data.currency,
      currentBalance: new Decimal(data.openingBalance).toFixed(4),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.phase3Store.treasuryAccounts.set(record.id, record);
    return record;
  }

  async listAccounts(companyId?: string): Promise<TreasuryAccountRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.treasuryAccounts.listByCompany(resolvedCompanyId);
      return rows.map((row) => {
        const mapped: TreasuryAccountRecord = {
          id: row.id,
          companyId: row.companyId,
          code: row.code,
          name: row.name,
          accountType: row.accountType,
          bankName: row.bankName ?? undefined,
          accountNumberMasked: row.accountNumberMasked ?? undefined,
          currency: row.currency,
          currentBalance: new Decimal(row.currentBalance).toFixed(4),
          isActive: row.isActive,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
        };
        this.phase3Store.treasuryAccounts.set(mapped.id, mapped);
        return mapped;
      });
    }

    const all = Array.from(this.phase3Store.treasuryAccounts.values());
    return companyId ? all.filter((a) => a.companyId === companyId) : all;
  }

  async recordPayment(rawBody: unknown): Promise<PaymentRecord> {
    const parsed = recordPaymentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Pago inválido',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;
    const companyId = repos ? await this.database.resolveCompanyId(data.companyId) : data.companyId;
    let account = this.phase3Store.treasuryAccounts.get(data.treasuryAccountId);
    if (repos && (!account || account.companyId !== companyId)) {
      const dbAcc = await repos.treasuryAccounts.findById(data.treasuryAccountId);
      if (dbAcc && dbAcc.companyId === companyId) {
        account = {
          id: dbAcc.id,
          companyId: dbAcc.companyId,
          code: dbAcc.code,
          name: dbAcc.name,
          accountType: dbAcc.accountType,
          bankName: dbAcc.bankName ?? undefined,
          accountNumberMasked: dbAcc.accountNumberMasked ?? undefined,
          currency: dbAcc.currency,
          currentBalance: new Decimal(dbAcc.currentBalance).toFixed(4),
          isActive: dbAcc.isActive,
          createdAt: dbAcc.createdAt.toISOString(),
          updatedAt: dbAcc.updatedAt.toISOString(),
        };
        this.phase3Store.treasuryAccounts.set(account.id, account);
      }
    }
    if (!account || account.companyId !== companyId) {
      throw new NotFoundException('Cuenta de tesorería no encontrada.');
    }

    const amountDec = new Decimal(data.amount);
    if (amountDec.lessThanOrEqualTo(0)) {
      throw new BadRequestException('El monto del pago debe ser mayor que cero.');
    }

    const paymentRate = data.currency === 'DOP' ? new Decimal(1) : new Decimal(data.exchangeRate);
    if (paymentRate.lessThanOrEqualTo(0)) {
      throw new BadRequestException('La tasa de cambio debe ser mayor que cero.');
    }

    let totalApplied = new Decimal(0);
    let totalFxDiffDop = new Decimal(0);
    const allocationRecords: PaymentAllocationRecord[] = [];

    if (repos && data.allocations.some(a => a.documentType === 'SUPPLIER_BILL')) {
      await this.listPayments(companyId);
    }
    for (const alloc of data.allocations) {
      const applied = new Decimal(alloc.amountApplied);
      if (applied.lessThanOrEqualTo(0)) {
        throw new BadRequestException('El monto aplicado debe ser mayor que cero.');
      }
      totalApplied = totalApplied.plus(applied);

      if (alloc.documentType === 'INVOICE') {
        if (data.direction !== 'INCOMING') {
          throw new BadRequestException('Las facturas de venta solo aceptan pagos INCOMING.');
        }
        const invoice = this.phase1Store.invoices.get(alloc.documentId);
        if (!invoice || invoice.companyId !== data.companyId) {
          throw new NotFoundException(`Factura ${alloc.documentId} no encontrada.`);
        }
        const openBalance = this.getInvoiceOpenBalance(invoice.id, invoice.grandTotal);
        if (applied.greaterThan(openBalance.plus('0.0001'))) {
          throw new BadRequestException(
            `El abono (${applied.toFixed(2)}) excede el saldo pendiente (${openBalance.toFixed(2)}) de ${invoice.eNcf}.`,
          );
        }

        const fx = computeExchangeDifference({
          direction: 'INCOMING',
          currency: invoice.currency,
          foreignAmount: applied,
          invoiceExchangeRate: invoice.exchangeRate,
          paymentExchangeRate: paymentRate,
        });
        totalFxDiffDop = totalFxDiffDop.plus(fx.fxDifferenceDop);

        allocationRecords.push({
          documentType: 'INVOICE',
          documentId: invoice.id,
          amountApplied: applied.toFixed(4),
          fxDifferenceDop: fx.fxDifferenceDop,
        });
      } else if (alloc.documentType === 'SUPPLIER_BILL') {
        if (data.direction !== 'OUTGOING') {
          throw new BadRequestException('Las facturas de proveedor solo aceptan pagos OUTGOING.');
        }
        const bill = (await this.phase2Store.readBills(companyId, alloc.documentId))[0]?.bill;
        if (!bill || bill.companyId !== companyId) {
          throw new NotFoundException(`Factura de proveedor ${alloc.documentId} no encontrada.`);
        }
        if (bill.status === 'MISMATCH_BLOCKED') {
          throw new BadRequestException(
            'La factura de proveedor está bloqueada por discrepancia en el cotejo de 3 vías.',
          );
        }
        const openBalance = this.getBillOpenBalance(bill.id, bill.netPayable);
        if (applied.greaterThan(openBalance.plus('0.0001'))) {
          throw new BadRequestException(
            `El pago (${applied.toFixed(2)}) excede el saldo neto por pagar (${openBalance.toFixed(2)}).`,
          );
        }

        const fx = computeExchangeDifference({
          direction: 'OUTGOING',
          currency: bill.currency,
          foreignAmount: applied,
          invoiceExchangeRate: bill.currency === 'USD' ? paymentRate : '1.0000',
          paymentExchangeRate: paymentRate,
        });
        totalFxDiffDop = totalFxDiffDop.plus(fx.fxDifferenceDop);

        if (openBalance.minus(applied).lessThanOrEqualTo('0.0001')) {
          bill.status = 'PAID';
        }

        allocationRecords.push({
          documentType: 'SUPPLIER_BILL',
          documentId: bill.id,
          amountApplied: applied.toFixed(4),
          fxDifferenceDop: fx.fxDifferenceDop,
        });
      } else {
        allocationRecords.push({
          documentType: alloc.documentType,
          documentId: alloc.documentId,
          amountApplied: applied.toFixed(4),
          fxDifferenceDop: '0.0000',
        });
      }
    }

    if (!data.isAdvance && data.allocations.length > 0 && totalApplied.greaterThan(amountDec.plus('0.0001'))) {
      throw new BadRequestException('La suma aplicada excede el monto total del pago.');
    }

    const baseAmountDop = amountDec.times(paymentRate).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const currentAccBal = new Decimal(account.currentBalance);
    const updatedAccBal =
      data.direction === 'INCOMING'
        ? currentAccBal.plus(amountDec)
        : currentAccBal.minus(amountDec);

    const now = new Date().toISOString();
    const updatedAccBalFixed = updatedAccBal.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);

    const record: PaymentRecord = {
      id: randomUUID(),
      companyId,
      treasuryAccountId: account.id,
      paymentNumber: repos ? '' : this.phase3Store.nextPaymentNumber(),
      direction: data.direction,
      counterpartyId: data.counterpartyId,
      method: data.method,
      status: 'POSTED',
      currency: data.currency,
      exchangeRate: paymentRate.toFixed(4),
      amount: amountDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      baseAmountDop: baseAmountDop.toFixed(4),
      fxDifferenceDop: totalFxDiffDop.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      isAdvance: data.isAdvance,
      paymentDate: data.paymentDate.slice(0, 10),
      reference: data.reference,
      notes: data.notes,
      allocations: allocationRecords,
      createdAt: now,
    };

    if (repos) {
      const created = await repos.payments.createWithAllocations(
        {
          id: record.id,
          companyId,
          treasuryAccountId: record.treasuryAccountId,
          direction: record.direction,
          counterpartyId: record.counterpartyId ?? null,
          method: record.method,
          status: record.status,
          currency: record.currency,
          exchangeRate: record.exchangeRate,
          amount: record.amount,
          baseAmountDop: record.baseAmountDop,
          fxDifferenceDop: record.fxDifferenceDop,
          isAdvance: record.isAdvance,
          paymentDate: record.paymentDate,
          reference: record.reference ?? null,
          notes: record.notes ?? null,
        },
        record.allocations.map((alloc) => ({
          documentType: alloc.documentType,
          documentId: alloc.documentId,
          amountApplied: alloc.amountApplied,
          fxDifferenceDop: alloc.fxDifferenceDop,
        })),
      );
      record.paymentNumber = created.paymentNumber;
      account.currentBalance = created.currentBalance;
      record.createdAt = created.createdAt.toISOString();
    } else {
      account.currentBalance = updatedAccBalFixed;
    }
    account.updatedAt = now;

    this.phase3Store.payments.set(record.id, record);
    return record;
  }

  async listPayments(companyId?: string): Promise<PaymentRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.payments.listByCompany(resolvedCompanyId);
      return rows.map((row) => {
        const mapped: PaymentRecord = {
          id: row.id,
          companyId: row.companyId,
          treasuryAccountId: row.treasuryAccountId,
          paymentNumber: row.paymentNumber,
          direction: row.direction,
          counterpartyId: row.counterpartyId ?? undefined,
          method: row.method,
          status: row.status,
          currency: row.currency,
          exchangeRate: new Decimal(row.exchangeRate).toFixed(4),
          amount: new Decimal(row.amount).toFixed(4),
          baseAmountDop: new Decimal(row.baseAmountDop).toFixed(4),
          fxDifferenceDop: new Decimal(row.fxDifferenceDop).toFixed(4),
          isAdvance: row.isAdvance,
          paymentDate: row.paymentDate,
          reference: row.reference ?? undefined,
          notes: row.notes ?? undefined,
          allocations: row.allocations.map((a) => ({
            documentType: a.documentType,
            documentId: a.documentId,
            amountApplied: new Decimal(a.amountApplied).toFixed(4),
            fxDifferenceDop: new Decimal(a.fxDifferenceDop).toFixed(4),
          })),
          createdAt: row.createdAt.toISOString(),
        };
        this.phase3Store.payments.set(mapped.id, mapped);
        return mapped;
      });
    }

    const all = Array.from(this.phase3Store.payments.values());
    return companyId ? all.filter((p) => p.companyId === companyId) : all;
  }

  getReceivablesAging(companyId: string, asOfDateStr?: string) {
    const asOfDate = asOfDateStr ? new Date(`${asOfDateStr.slice(0, 10)}T00:00:00Z`) : new Date();
    const items = Array.from(this.phase1Store.invoices.values())
      .filter((inv) => inv.companyId === companyId && inv.documentType !== 'E34' && inv.status !== 'VOIDED')
      .map((inv) => {
        const open = this.getInvoiceOpenBalance(inv.id, inv.grandTotal);
        const customer = inv.customerId ? this.phase1Store.customers.get(inv.customerId) : undefined;
        const creditDays = customer?.creditDays ?? 0;
        const issueDate = new Date(inv.issueDate);
        const dueDate = new Date(issueDate.getTime() + creditDays * 86_400_000);
        const openDop = open.times(inv.exchangeRate);

        return {
          documentId: inv.id,
          documentNumber: inv.eNcf,
          counterpartyId: inv.customerId ?? 'CONSUMIDOR_FINAL',
          issueDate,
          dueDate,
          openBalanceDop: openDop.toFixed(4),
        };
      });

    return computeAgingReport(items, asOfDate);
  }

  async getPayablesAging(companyId: string, asOfDateStr?: string) {
    const asOfDate = asOfDateStr ? new Date(`${asOfDateStr.slice(0, 10)}T00:00:00Z`) : new Date();
    if (this.database.repositories) await this.listPayments(companyId);
    const items = (await this.phase2Store.readBills(companyId))
      .filter(({ bill }) => bill.status !== 'CANCELLED' && bill.status !== 'PAID')
      .map(({ bill, supplier }) => {
        const open = this.getBillOpenBalance(bill.id, bill.netPayable);
        const termsDays = supplier?.paymentTermsDays ?? 30;
        const issueDate = new Date(bill.issueDate);
        const dueDate = new Date(issueDate.getTime() + termsDays * 86_400_000);

        return {
          documentId: bill.id,
          documentNumber: bill.vendorFiscalSequence ?? bill.id.slice(0, 8),
          counterpartyId: bill.supplierId,
          issueDate,
          dueDate,
          openBalanceDop: open.toFixed(4),
        };
      });

    return computeAgingReport(items, asOfDate);
  }

  importAndReconcileStatement(rawBody: unknown) {
    const parsed = importBankStatementSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Extracto bancario inválido',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const account = this.phase3Store.treasuryAccounts.get(data.treasuryAccountId);
    if (!account || account.companyId !== data.companyId) {
      throw new NotFoundException('Cuenta de tesorería no encontrada.');
    }

    const statementLines =
      data.format === 'CSV'
        ? parseBankStatementCsv(data.content)
        : parseBankStatementOfx(data.content);

    const ledgerEntries = Array.from(this.phase3Store.payments.values())
      .filter(
        (p) =>
          p.companyId === data.companyId &&
          p.treasuryAccountId === data.treasuryAccountId &&
          p.status === 'POSTED',
      )
      .map((p) => ({
        paymentId: p.id,
        paymentDate: p.paymentDate,
        reference: p.reference ?? p.paymentNumber,
        signedAmount:
          p.direction === 'INCOMING' ? p.amount : new Decimal(p.amount).negated().toFixed(4),
      }));

    const reconciliation = matchBankStatementLines(statementLines, ledgerEntries);
    const statementRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      treasuryAccountId: data.treasuryAccountId,
      format: data.format,
      periodLabel: data.periodLabel,
      totalLines: statementLines.length,
      matchedLines: reconciliation.matched.length,
      importedAt: new Date().toISOString(),
    };
    this.phase3Store.bankStatements.set(statementRecord.id, statementRecord);

    return {
      statement: statementRecord,
      reconciliation,
    };
  }

  createGatewayIntent(rawBody: unknown): PaymentGatewayIntentRecord {
    const parsed = gatewayPaymentIntentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Solicitud de pasarela inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const invoice = this.phase1Store.invoices.get(data.invoiceId);
    if (!invoice || invoice.companyId !== data.companyId) {
      throw new NotFoundException('Factura no encontrada para generar intención de cobro.');
    }

    const adapter = this.gateways[data.provider];
    const response = adapter.createIntent({
      companyId: data.companyId,
      invoiceId: data.invoiceId,
      orderNumber: data.orderNumber,
      amount: data.amount,
      currency: data.currency,
      returnUrl: data.returnUrl,
    });

    const record: PaymentGatewayIntentRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      invoiceId: data.invoiceId,
      provider: response.provider,
      orderNumber: data.orderNumber,
      currency: data.currency,
      amount: new Decimal(data.amount).toFixed(4),
      status: response.status,
      checkoutUrl: response.checkoutUrl,
      metadata: response.metadata,
      createdAt: new Date().toISOString(),
    };
    this.phase3Store.gatewayIntents.set(record.id, record);
    return record;
  }

  private getInvoiceOpenBalance(invoiceId: string, grandTotal: string): Decimal {
    let applied = new Decimal(0);
    for (const payment of this.phase3Store.payments.values()) {
      if (payment.status !== 'POSTED') continue;
      for (const alloc of payment.allocations) {
        if (alloc.documentType === 'INVOICE' && alloc.documentId === invoiceId) {
          applied = applied.plus(alloc.amountApplied);
        }
      }
    }
    // Restar notas de crédito E34 referenciadas a esta factura
    for (const doc of this.phase1Store.invoices.values()) {
      if (
        doc.documentType === 'E34' &&
        doc.referenceInvoiceId === invoiceId &&
        doc.status !== 'VOIDED'
      ) {
        applied = applied.plus(doc.grandTotal);
      }
    }
    return Decimal.max(0, new Decimal(grandTotal).minus(applied));
  }

  private getBillOpenBalance(billId: string, netPayable: string): Decimal {
    let applied = new Decimal(0);
    for (const payment of this.phase3Store.payments.values()) {
      if (payment.status !== 'POSTED') continue;
      for (const alloc of payment.allocations) {
        if (alloc.documentType === 'SUPPLIER_BILL' && alloc.documentId === billId) {
          applied = applied.plus(alloc.amountApplied);
        }
      }
    }
    return Decimal.max(0, new Decimal(netPayable).minus(applied));
  }
}
