import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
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
  returnShare,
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
  holdCartSchema,
} from '@rubro/shared';
import Decimal from 'decimal.js';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import { Phase1StoreService } from '../store/phase1-store.service';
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
    @Inject(Phase1StoreService)
    private readonly phase1Store: Phase1StoreService,
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
  ) {}

  async seedStandardAccounts(companyId: string): Promise<StoredAccountRecord[]> {
    if (!companyId || companyId.trim().length === 0) {
      throw new BadRequestException('companyId es obligatorio.');
    }

    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const created: StoredAccountRecord[] = [];
      for (const template of DO_STANDARD_CHART_OF_ACCOUNTS) {
        const existing = await repos.chartOfAccounts.findByCode(resolvedCompanyId, template.code);
        if (existing) {
          created.push(this.mapAccountRow(existing));
          continue;
        }
        const row = await repos.chartOfAccounts.create({
          companyId: resolvedCompanyId,
          code: template.code,
          name: template.name,
          category: template.category,
          normalBalance: template.normalBalance,
          isSystem: template.isSystem ?? true,
        });
        created.push(this.mapAccountRow(row));
      }
      return created;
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

  async createAccount(rawBody: unknown): Promise<StoredAccountRecord> {
    const parsed = createAccountSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Cuenta contable inválida', issues: parsed.error.issues });
    }
    const data = parsed.data;
    const repos = this.database.repositories;

    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const dup = await repos.chartOfAccounts.findByCode(companyId, data.code);
      if (dup) {
        throw new BadRequestException(`La cuenta ${data.code} ya existe para esta empresa.`);
      }
      const row = await repos.chartOfAccounts.create({
        companyId,
        code: data.code,
        name: data.name,
        category: data.category,
        normalBalance: data.normalBalance,
        isSystem: false,
      });
      return this.mapAccountRow(row);
    }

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

  async listAccounts(companyId?: string): Promise<StoredAccountRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.chartOfAccounts.listByCompany(resolvedCompanyId);
      return rows.map((row) => this.mapAccountRow(row)).sort((a, b) => a.code.localeCompare(b.code));
    }

    const all = Array.from(this.store.accounts.values());
    const filtered = companyId ? all.filter((a) => a.companyId === companyId) : all;
    return filtered.sort((a, b) => a.code.localeCompare(b.code));
  }

  private mapAccountRow(row: {
    id: string;
    companyId: string;
    code: string;
    name: string;
    category: StoredAccountRecord['category'];
    normalBalance: StoredAccountRecord['normalBalance'];
    isSystem: boolean;
    isActive: boolean;
    createdAt: Date;
  }): StoredAccountRecord {
    return {
      id: row.id,
      companyId: row.companyId,
      code: row.code,
      name: row.name,
      category: row.category,
      normalBalance: row.normalBalance,
      isSystem: row.isSystem,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async postJournalEntry(rawBody: unknown): Promise<StoredJournalEntryRecord> {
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

  async listJournalEntries(companyId?: string): Promise<StoredJournalEntryRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.journalEntries.listByCompany(resolvedCompanyId);
      return rows.map((row) => ({
        id: row.id,
        companyId: row.companyId,
        entryNumber: row.entryNumber,
        entryDate: row.entryDate,
        sourceType: row.sourceType,
        referenceId: row.referenceId ?? undefined,
        description: row.description,
        lines: row.lines.map((l) => ({
          accountCode: l.accountCode,
          description: l.description ?? undefined,
          debit: new Decimal(l.debit).toFixed(2),
          credit: new Decimal(l.credit).toFixed(2),
        })),
        totalDebit: new Decimal(row.totalDebit).toFixed(2),
        totalCredit: new Decimal(row.totalCredit).toFixed(2),
        createdAt: row.createdAt.toISOString(),
      }));
    }

    return companyId
      ? this.store.journalEntries.filter((e) => e.companyId === companyId)
      : this.store.journalEntries;
  }

  async autoPostSale(rawBody: unknown): Promise<StoredJournalEntryRecord> {
    const parsed = autoPostSaleSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de venta inválidos', issues: parsed.error.issues });
    }
    const d = parsed.data;
    await this.seedStandardAccounts(d.companyId);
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

  async autoPostPurchase(rawBody: unknown): Promise<StoredJournalEntryRecord> {
    const parsed = autoPostPurchaseSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de compra inválidos', issues: parsed.error.issues });
    }
    const d = parsed.data;
    await this.seedStandardAccounts(d.companyId);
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

  async autoPostPayment(rawBody: unknown): Promise<StoredJournalEntryRecord> {
    const parsed = autoPostPaymentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de pago inválidos', issues: parsed.error.issues });
    }
    const d = parsed.data;
    await this.seedStandardAccounts(d.companyId);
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

  async autoPostPayroll(rawBody: unknown): Promise<StoredJournalEntryRecord> {
    const parsed = autoPostPayrollSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de nómina inválidos', issues: parsed.error.issues });
    }
    const d = parsed.data;
    await this.seedStandardAccounts(d.companyId);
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

  async getGeneralLedger(companyId: string, accountCode?: string) {
    const accounts = await this.listAccounts(companyId);
    const entries = await this.listJournalEntries(companyId);
    return computeGeneralLedger(accounts, entries, accountCode);
  }

  async getTrialBalance(companyId: string) {
    return computeTrialBalance(
      await this.listAccounts(companyId),
      await this.listJournalEntries(companyId),
    );
  }

  async getIncomeStatement(companyId: string) {
    return computeIncomeStatement(
      await this.listAccounts(companyId),
      await this.listJournalEntries(companyId),
    );
  }

  private async posCompany(requested?: string) {
    const company = await this.database.resolveCompanyId();
    if (requested && requested !== 'default-company' && requested !== company) {
      throw new NotFoundException('Empresa no encontrada.');
    }
    return company;
  }

  private validateSessionId(id: string) {
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
      throw new BadRequestException('Identificador de turno inválido.');
    }
  }

  private async cartOwner(actor?: string) {
    if (!actor) throw new ForbiddenException('Se requiere una sesión autenticada.');
    const repo = this.database.repositories?.heldCarts;
    if (!repo) throw new BadRequestException('Suspender ventas requiere PostgreSQL.');
    return { repo, companyId: await this.posCompany(), cashierId: actor };
  }

  async listHeld(actor?: string) {
    const { repo, companyId, cashierId } = await this.cartOwner(actor);
    return repo.list(companyId, cashierId);
  }

  async discard(id: string, actor?: string) {
    this.validateSessionId(id);
    const { repo, companyId, cashierId } = await this.cartOwner(actor);
    const removed = await repo.discard(companyId, cashierId, id);
    if (!removed) throw new NotFoundException('Carrito no encontrado.');
    return removed;
  }

  async suspend(body: unknown, actor?: string, role?: string) {
    const parsed = holdCartSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Carrito inválido. Revisa los artículos y cantidades.');
    if (parsed.data.lines.some(l => l.discount) && !['ADMIN', 'OWNER'].includes(role ?? '')) {
      throw new ForbiddenException('No tienes permiso para autorizar descuentos.');
    }
    return this.accessCart(parsed.data.sessionId, parsed.data, actor);
  }

  async resume(id: string, sessionId: string, actor?: string) {
    this.validateSessionId(id);
    this.validateSessionId(sessionId);
    return this.accessCart(sessionId, { id }, actor);
  }

  private async accessCart(sessionId: string, input: ReturnType<typeof holdCartSchema.parse> | { id: string }, actor?: string) {
    const { repo, companyId, cashierId } = await this.cartOwner(actor);
    const result = await repo.access(companyId, cashierId, sessionId, input);
    if (result === 'missing') throw new NotFoundException('No se encontró el carrito o el turno abierto.');
    if (typeof result === 'string') {
      throw new ConflictException({
        customer: 'El cliente ya no está disponible.',
        warehouse: 'El almacén está inactivo o no existe.',
        stock: 'No hay suficientes existencias en el almacén. Revisa el inventario.',
        catalog: 'Un artículo ya no está disponible en el catálogo.',
      }[result]);
    }
    return result;
  }

  async posSession(filter: { id: string } | { register: string }, actor?: string) {
    if ('register' in filter) {
      if (!filter.register?.trim()) throw new BadRequestException('Indique la caja.');
      filter.register = filter.register.trim().toUpperCase();
    } else {
      this.validateSessionId(filter.id);
    }
    const repo = this.database.repositories?.pos;
    const row = repo ? await repo.session(await this.posCompany(), actor, filter)
      : [...this.store.posSessions.values()].find(s =>
        this.store.posOwners.get(s.id) === actor && ('id' in filter ? s.id === filter.id
          : s.status === 'OPEN' && s.registerCode === filter.register));
    if (!row) throw new NotFoundException('Turno no encontrado.');
    if (repo) return row;
    const sessionReceipts = [...this.store.posReceipts.values()].filter((r) => r.sessionId === row.id);
    let cash = new Decimal(0);
    let card = new Decimal(0);
    let transfer = new Decimal(0);
    for (const r of sessionReceipts) {
      if (r.payments && r.payments.length > 0) {
        let remainingChange = new Decimal(r.changeAmount);
        for (const split of r.payments) {
          let amt = new Decimal(split.amount);
          if (split.method === 'CASH' && remainingChange.gt(0)) {
            const deduct = Decimal.min(amt, remainingChange);
            amt = amt.minus(deduct);
            remainingChange = remainingChange.minus(deduct);
          }
          if (split.method === 'CASH') cash = cash.plus(amt);
          else if (split.method === 'CARD') card = card.plus(amt);
          else if (split.method === 'TRANSFER') transfer = transfer.plus(amt);
        }
      } else if (r.paymentMethod === 'CASH') {
        cash = cash.plus(r.grandTotal);
      } else if (r.paymentMethod === 'CARD') {
        card = card.plus(r.grandTotal);
      } else if (r.paymentMethod === 'TRANSFER') {
        transfer = transfer.plus(r.grandTotal);
      }
    }
    return {
      ...row,
      receiptCount: sessionReceipts.length,
      salesByMethod: {
        CASH: cash.toFixed(4),
        CARD: card.toFixed(4),
        TRANSFER: transfer.toFixed(4),
      },
    };
  }

  async previewReturn(number: string, body: unknown, actor?: string, role?: string) {
    if (!actor || !['ADMIN', 'OWNER'].includes(role ?? '')) throw new ForbiddenException('Se requiere autorización.');
    if (!body || typeof body !== 'object' || !('lineIndex' in body) || !('quantity' in body) ||
        typeof body.lineIndex !== 'number' || !Number.isSafeInteger(body.lineIndex) || body.lineIndex < 0 ||
        typeof body.quantity !== 'number' || !Number.isSafeInteger(body.quantity) || body.quantity <= 0) {
      throw new BadRequestException('Indica una línea y una cantidad entera positiva.');
    }
    const receipt = await this.posReceipt(number, actor, role);
    const line: Record<string, unknown> | undefined = receipt.items[body.lineIndex];
    if (!line) throw new BadRequestException('Línea inexistente.');
    const { quantity, lineTotal, lineTax, discountAmount } = line;
    if (typeof quantity !== 'string' || !/^\d+$/.test(quantity) || typeof lineTotal !== 'string' ||
        typeof lineTax !== 'string' || (discountAmount !== undefined && typeof discountAmount !== 'string')) {
      throw new ConflictException('El ticket no tiene un desglose compatible.');
    }
    const returnedMap =
      'returnedByLine' in receipt && receipt.returnedByLine && typeof receipt.returnedByLine === 'object'
        ? (receipt.returnedByLine as Record<number, number>)
        : {};
    const alreadyReturned = returnedMap[body.lineIndex] ?? 0;
    const remainingBefore = BigInt(quantity) - BigInt(alreadyReturned);
    if (BigInt(body.quantity) > remainingBefore) {
      throw new BadRequestException(
        alreadyReturned > 0
          ? `La cantidad supera el saldo disponible (${remainingBefore.toString()}). Ya se devolvieron ${alreadyReturned}.`
          : 'La cantidad supera lo vendido.',
      );
    }
    return {
      preview: true,
      receiptNumber: number,
      lineIndex: body.lineIndex,
      quantity: body.quantity,
      alreadyReturned,
      remainingQuantity: Number(remainingBefore - BigInt(body.quantity)),
      ...returnShare({ quantity, lineTotal, lineTax, discountAmount }, body.quantity, alreadyReturned),
    };
  }

  async listPosReturns(receiptNumber?: string, role?: string) {
    if (!['ADMIN', 'OWNER', 'ACCOUNTANT', 'CASHIER'].includes(role ?? '')) {
      throw new ForbiddenException('Sin permisos para consultar devoluciones POS.');
    }
    const repo = this.database.repositories?.pos;
    if (!repo) return [];
    const companyId = await this.posCompany();
    return repo.listReturns(companyId, receiptNumber);
  }

  async createPosReturn(
    number: string,
    rawBody: unknown,
    actor?: string,
    role?: string,
    actorUserName?: string,
    idempotencyKey?: string,
  ) {
    if (!actor || !['ADMIN', 'OWNER'].includes(role ?? '')) {
      throw new ForbiddenException('Solo un propietario o administrador puede registrar devoluciones o anulaciones.');
    }
    if (!rawBody || typeof rawBody !== 'object') {
      throw new BadRequestException('Cuerpo de devolución inválido.');
    }
    const body = rawBody as Record<string, unknown>;
    const returnType = body.returnType === 'VOID' ? 'VOID' : 'PARTIAL';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (reason.length < 3) {
      throw new BadRequestException('Debes indicar un motivo de al menos 3 caracteres.');
    }
    const refundSessionId =
      typeof body.refundSessionId === 'string' && body.refundSessionId.trim().length > 0
        ? body.refundSessionId.trim()
        : undefined;

    let lines: Array<{ lineIndex: number; quantity: number }> | undefined;
    if (returnType === 'PARTIAL') {
      if (!Array.isArray(body.lines) || body.lines.length === 0) {
        throw new BadRequestException('Debes indicar al menos una línea para devolver.');
      }
      lines = [];
      for (const l of body.lines) {
        if (!l || typeof l !== 'object') throw new BadRequestException('Línea de devolución inválida.');
        const item = l as Record<string, unknown>;
        if (typeof item.lineIndex !== 'number' || !Number.isSafeInteger(item.lineIndex) || item.lineIndex < 0 ||
            typeof item.quantity !== 'number' || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
          throw new BadRequestException('Cada línea requiere lineIndex >= 0 y quantity entero positivo.');
        }
        lines.push({ lineIndex: item.lineIndex, quantity: item.quantity });
      }
    }

    const repo = this.database.repositories?.pos;
    if (!repo) {
      throw new ConflictException('Las devoluciones transaccionales requieren base de datos PostgreSQL.');
    }
    const companyId = await this.posCompany();
    const requestKey = idempotencyKey?.trim() || undefined;
    if (requestKey && requestKey.length > 128) {
      throw new BadRequestException('Idempotency-Key demasiado larga.');
    }
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ number, returnType, reason, lines: lines ?? null, refundSessionId: refundSessionId ?? null }))
      .digest('hex');

    const result = await repo.createReturn({
      companyId,
      receiptNumber: number,
      returnType,
      reason,
      lines,
      refundSessionId,
      authorizedBy: actor,
      authorizedByName: actorUserName?.trim() || role || 'Supervisor',
      requestKey,
      requestHash,
    });

    if (result === 'missing') throw new NotFoundException('Ticket no encontrado.');
    if (result === 'conflict') throw new ConflictException('La Idempotency-Key ya fue usada con otro payload.');
    if (result === 'alreadyReturned') throw new ConflictException('El ticket ya fue devuelto o anulado en su totalidad.');
    if (result === 'exceedsBalance') throw new BadRequestException('La cantidad supera el saldo pendiente de devolución.');
    if (result === 'invalidLine') throw new BadRequestException('Línea o cantidad de devolución inválida.');
    if (result === 'incompatible') throw new ConflictException('El ticket no tiene un desglose compatible para devolución.');
    return result;
  }

  async posReceipt(number: string, actor?: string, role?: string) {
    const repo = this.database.repositories?.pos;
    const anyCashier = ['ADMIN', 'OWNER', 'ACCOUNTANT'].includes(role ?? '');
    const row = repo ? await repo.receipt(await this.posCompany(), actor, number, anyCashier)
      : [...this.store.posReceipts.values()].find(r => r.receiptNumber === number && (anyCashier || this.store.posOwners.get(r.sessionId) === actor));
    if (!row) throw new NotFoundException('Ticket no encontrado.');
    return row;
  }

  async openPosSession(rawBody: unknown, actor?: string) {
    const parsed = openCashRegisterSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Apertura de caja inválida', issues: parsed.error.issues });
    }
    const d = parsed.data;
    const repo = this.database.repositories?.pos;
    const companyId = repo ? await this.posCompany(d.companyId) : d.companyId;
    const registerCode = d.registerCode.toUpperCase();
    if (registerCode.length > 32) throw new BadRequestException('Código de caja demasiado largo.');
    const opening = new Decimal(d.openingCashDop).toFixed(4);
    const session: PosCashSessionRecord = {
      id: randomUUID(),
      companyId, registerCode,
      cashierName: d.cashierName,
      status: 'OPEN',
      openingCashDop: opening,
      cashSalesDop: '0.0000',
      expectedCashDop: opening,
      openedAt: new Date().toISOString(),
    };
    if (repo) {
      const row = await repo.open({
        companyId, registerCode, cashierName: d.cashierName, cashierUserId: actor,
        openingCashDop: opening, expectedCashDop: opening,
      }, DO_STANDARD_CHART_OF_ACCOUNTS.map(a => ({
        companyId, code: a.code, name: a.name, category: a.category,
        normalBalance: a.normalBalance, isSystem: a.isSystem ?? true,
      })));
      if (!row) throw new ConflictException('La caja ya tiene un turno abierto.');
      return row;
    }
    await this.seedStandardAccounts(companyId);
    if ([...this.store.posSessions.values()].some(s =>
      s.companyId === companyId && s.registerCode === registerCode && s.status === 'OPEN'
    )) throw new ConflictException('La caja ya tiene un turno abierto.');
    if (actor) this.store.posOwners.set(session.id, actor);
    this.store.posSessions.set(session.id, session);
    return session;
  }

  async posCheckout(rawBody: unknown, actor?: string, key?: string, actorRole?: string, actorUserName?: string) {
    const parsed = posCheckoutSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Checkout POS inválido', issues: parsed.error.issues });
    }
    const d = parsed.data;
    this.validateSessionId(d.sessionId);
    const catalog = !!d.fiscalKind || !!d.heldCartId || !!d.warehouseId || d.items.some(i => i.itemId);
    if (catalog && (!this.database.repositories || !key || d.items.some(i => !i.itemId))) {
      throw new BadRequestException('Se requiere PostgreSQL, clave de venta y artículos del catálogo.');
    }
    if (key !== undefined && !this.database.repositories) {
      throw new BadRequestException('Idempotency-Key requiere PostgreSQL.');
    }
    if (key !== undefined && !/^[a-zA-Z0-9._:-]{1,128}$/.test(key)) {
      throw new BadRequestException('Idempotency-Key inválida.');
    }
    let subtotal = new Decimal(0);
    let taxTotal = new Decimal(0);
    let discountTotal = new Decimal(0);
    const computedItems = d.items.map((item) => {
      const qty = new Decimal(item.quantity);
      if (qty.lte(0)) throw new BadRequestException('Cantidad inválida.');
      const price = new Decimal(item.unitPrice);
      const amount = qty.times(price).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      const rawDiscount = item.discountAmount ? new Decimal(item.discountAmount) : new Decimal(0);
      const lineDiscount = rawDiscount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      if (lineDiscount.lt(0) || lineDiscount.gt(amount)) {
        throw new BadRequestException(
          `El descuento de "${item.name}" (${lineDiscount.toFixed(2)}) no puede superar el importe de la línea (${amount.toFixed(2)}).`,
        );
      }
      const discountedAmount = amount.minus(lineDiscount);
      const lineSub = item.priceIncludesTax
        ? discountedAmount.times(100).dividedBy(new Decimal(item.taxRatePercent).plus(100)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        : discountedAmount;
      const lineTax = item.priceIncludesTax ? discountedAmount.minus(lineSub)
        : lineSub.times(item.taxRatePercent).dividedBy(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      subtotal = subtotal.plus(lineSub);
      taxTotal = taxTotal.plus(lineTax);
      discountTotal = discountTotal.plus(lineDiscount);
      return {
        ...(item.itemId ? { itemId: item.itemId, warehouseId: d.warehouseId, priceIncludesTax: !!item.priceIncludesTax } : {}),
        sku: item.sku,
        name: item.name,
        quantity: qty.toString(),
        unitPrice: price.toFixed(2),
        ...(lineDiscount.gt(0) ? { discountAmount: lineDiscount.toFixed(2) } : {}),
        taxRatePercent: item.taxRatePercent,
        lineTotal: lineSub.toFixed(2),
        lineTax: lineTax.toFixed(2),
      };
    });

    const hasDiscount = discountTotal.gt(0);
    const discountReason = d.discountReason?.trim() || undefined;
    if (hasDiscount) {
      if (!actorRole || !['OWNER', 'ADMIN'].includes(actorRole)) {
        throw new ForbiddenException(
          'Los descuentos requieren autorización de un administrador o propietario.',
        );
      }
      if (!discountReason || discountReason.length < 3) {
        throw new BadRequestException(
          'Indica un motivo de al menos 3 caracteres para aplicar el descuento.',
        );
      }
    }
    const discountAuthorizedBy = hasDiscount ? (actor ?? null) : null;
    const discountAuthorizedByName = hasDiscount ? (actorUserName?.trim() || actorRole || 'ADMIN') : null;

    const grandTotal = subtotal.plus(taxTotal);
    if (grandTotal.lte(0)) throw new BadRequestException('El total debe ser positivo.');

    const isMixed = d.paymentMethod === 'MIXED' || (Array.isArray(d.payments) && d.payments.length > 0);
    let normalizedPayments: Array<{ method: 'CASH' | 'CARD' | 'TRANSFER'; amount: string }> = [];
    let tendered = new Decimal(0);
    let change = new Decimal(0);
    let cashNet = new Decimal(0);
    let electronicTotal = new Decimal(0);

    if (isMixed) {
      if (!d.payments || d.payments.length < 2) {
        throw new BadRequestException('Indica al menos dos métodos de pago para cobro mixto.');
      }
      let cashTendered = new Decimal(0);
      for (const split of d.payments) {
        const amt = new Decimal(split.amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
        if (amt.lte(0)) {
          throw new BadRequestException('Cada monto de pago mixto debe ser mayor que cero.');
        }
        normalizedPayments.push({ method: split.method, amount: amt.toFixed(2) });
        if (split.method === 'CASH') cashTendered = cashTendered.plus(amt);
        else electronicTotal = electronicTotal.plus(amt);
        tendered = tendered.plus(amt);
      }
      if (electronicTotal.gt(grandTotal)) {
        throw new BadRequestException('Los pagos electrónicos no pueden superar el total de la venta.');
      }
      if (tendered.lt(grandTotal)) {
        throw new BadRequestException(
          `La suma de los pagos (${tendered.toFixed(2)}) es menor al total (${grandTotal.toFixed(2)}).`,
        );
      }
      change = tendered.minus(grandTotal);
      cashNet = cashTendered.minus(change);
      if (cashNet.lt(0)) {
        throw new BadRequestException('La devuelta no puede superar el efectivo recibido.');
      }
    } else {
      if (!d.amountTendered) {
        throw new BadRequestException('Indica el monto recibido.');
      }
      tendered = new Decimal(d.amountTendered).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      if (d.paymentMethod === 'CASH' && tendered.lessThan(grandTotal)) {
        throw new BadRequestException(
          `El efectivo recibido (${tendered.toFixed(2)}) es menor al total (${grandTotal.toFixed(2)}).`,
        );
      }
      if (d.paymentMethod !== 'CASH' && !tendered.eq(grandTotal)) {
        throw new BadRequestException('El cobro electrónico debe coincidir con el total.');
      }
      change = d.paymentMethod === 'CASH' ? tendered.minus(grandTotal) : new Decimal(0);
      if (d.paymentMethod === 'CASH') cashNet = grandTotal;
      else electronicTotal = grandTotal;
      normalizedPayments = [{ method: d.paymentMethod as 'CASH' | 'CARD' | 'TRANSFER', amount: tendered.toFixed(2) }];
    }

    const now = new Date().toISOString();
    const lines = buildSaleJournalLines({
      subtotal: subtotal.toFixed(4), taxTotal: taxTotal.toFixed(4), isCash: true,
    });
    if (isMixed) {
      const creditLines = lines.slice(1);
      lines.length = 0;
      if (cashNet.gt(0)) {
        lines.push({ accountCode: '1101', debit: cashNet.toFixed(4), credit: '0', description: 'Efectivo POS (mixto)' });
      }
      if (electronicTotal.gt(0)) {
        lines.push({ accountCode: '1102', debit: electronicTotal.toFixed(4), credit: '0', description: 'Cobro electrónico POS (mixto)' });
      }
      lines.push(...creditLines);
    } else if (d.paymentMethod !== 'CASH') {
      lines[0] = { ...lines[0]!, accountCode: '1102', description: 'Cobro electrónico POS' };
    }
    const render = (
      receiptNumber: string,
      company?: { legalName: string; taxId: string; address?: string | null; phone?: string | null },
      customer?: { legalName: string; taxId?: string | null },
      meta?: { cashierName?: string; registerCode?: string; fiscalNumber?: string | null },
    ) => {
      const base = {
        paymentMethod: isMixed ? ('MIXED' as const) : d.paymentMethod,
        payments: normalizedPayments,
        companyName: company?.legalName ?? d.companyName,
        companyAddress: company?.address ?? undefined,
        companyPhone: company?.phone ?? undefined,
        rnc: company?.taxId ?? d.rnc,
        fiscalNumber: meta?.fiscalNumber ?? undefined,
        receiptNumber,
        date: now,
        cashierName: meta?.cashierName,
        registerCode: meta?.registerCode,
        customerName: customer?.legalName,
        customerTaxId: customer?.taxId ?? undefined,
        discountTotal: discountTotal.toFixed(2),
        discountReason: hasDiscount ? discountReason : undefined,
        discountAuthorizedByName: discountAuthorizedByName ?? undefined,
        items: computedItems,
        subtotal: subtotal.toFixed(2),
        taxTotal: taxTotal.toFixed(2),
        grandTotal: grandTotal.toFixed(2),
        tendered: tendered.toFixed(2),
        change: change.toFixed(2),
      };
      return {
        ticket58mm: formatThermalTicket({ ...base, width: '58mm' }),
        ticket80mm: formatThermalTicket({ ...base, width: '80mm' }),
      };
    };
    const sale = {
      id: randomUUID(), sessionId: d.sessionId,
      paymentMethod: isMixed ? ('MIXED' as const) : d.paymentMethod,
      paymentsJson: normalizedPayments,
      customerId: d.customerId ?? null,
      discountTotal: discountTotal.toFixed(4),
      discountReason: hasDiscount ? discountReason ?? null : null,
      discountAuthorizedBy,
      discountAuthorizedByName,
      subtotal: subtotal.toFixed(4), taxTotal: taxTotal.toFixed(4), grandTotal: grandTotal.toFixed(4),
      amountTendered: tendered.toFixed(4), changeAmount: change.toFixed(4),
    };
    const repo = this.database.repositories?.pos;
    if (repo) {
      if (!validateBalancedJournalEntry(lines).isValid) throw new BadRequestException('Asiento inválido.');
      const companyId = await this.posCompany(d.companyId);
      const result = await repo.checkout({
        ...sale, companyId, itemsJson: computedItems, createdAt: new Date(now), requestKey: key,
        requestHash: key ? createHash('sha256').update(JSON.stringify({ ...d, companyId })).digest('hex') : undefined,
      }, actor, lines.map(l => ({
        accountCode: l.accountCode, description: l.description, debit: String(l.debit), credit: String(l.credit),
      })), render, catalog ? { warehouseId: d.warehouseId, items: d.items } : undefined, d.heldCartId,
        d.fiscalKind ? { kind: d.fiscalKind, lines: computedItems } : undefined);
      if (result === 'sequence') throw new ConflictException('No hay una secuencia fiscal vigente con saldo para este comprobante. Revisa Configuración fiscal.');
      if (result === 'invalidFiscal') throw new BadRequestException('Configura la razón social y el RNC de la empresa. Salvo para consumo, selecciona un cliente con identificación.');
      if (result === 'heldMissing') throw new ConflictException('El carrito ya fue cobrado, sustituido o descartado.');
      if (result === 'catalog') throw new ConflictException('El catálogo cambió. Actualiza la lista y revisa los precios.');
      if (result === 'stock') throw new ConflictException('Existencias insuficientes o almacén no disponible.');
      if (result === 'customer') throw new BadRequestException('El cliente seleccionado no existe o está inactivo.');
      if (result === 'missing') throw new NotFoundException('Turno no encontrado.');
      if (result === 'closed') throw new BadRequestException('El turno está cerrado.');
      if (result === 'conflict') throw new ConflictException('La clave ya corresponde a otra venta.');
      return result;
    }
    const session = this.store.posSessions.get(d.sessionId);
    if (!session || this.store.posOwners.get(session.id) !== actor || session.companyId !== d.companyId) {
      throw new NotFoundException('Sesión de caja POS no encontrada.');
    }
    if (session.status !== 'OPEN') {
      throw new BadRequestException('La sesión de caja POS ya está cerrada.');
    }
    let customer: { id: string; legalName: string; taxId?: string | null } | undefined;
    if (d.customerId) {
      const found = this.phase1Store.customers.get(d.customerId);
      if (!found || found.companyId !== d.companyId || !found.isActive) {
        throw new BadRequestException('El cliente seleccionado no existe o está inactivo.');
      }
      customer = { id: found.id, legalName: found.legalName, taxId: found.taxId ?? null };
    }

    const receiptNumber = this.store.nextReceiptNumber();
    const journalEntry = await this.persistEntry({
      companyId: d.companyId, entryDate: now.slice(0, 10), sourceType: 'POS',
      referenceId: receiptNumber, description: `Venta POS ${receiptNumber}`, lines,
    });

    if (cashNet.gt(0)) {
      const nextCashSales = new Decimal(session.cashSalesDop).plus(cashNet);
      session.cashSalesDop = nextCashSales.toFixed(4);
      session.expectedCashDop = new Decimal(session.openingCashDop).plus(nextCashSales).toFixed(4);
    }

    const { paymentsJson: _paymentsJson, ...saleFields } = sale;
    const receipt: PosReceiptRecord = {
      ...saleFields,
      payments: normalizedPayments,
      customerId: customer?.id ?? null,
      customerName: customer?.legalName ?? null,
      customerTaxId: customer?.taxId ?? null,
      companyId: d.companyId,
      receiptNumber,
      items: computedItems,
      ...render(receiptNumber, undefined, customer, {
        cashierName: session.cashierName,
        registerCode: session.registerCode,
      }),
      journalEntryId: journalEntry.id,
      createdAt: now,
    };
    this.store.posReceipts.set(receipt.id, receipt);
    return receipt;
  }

  async closePosSession(sessionId: string, rawBody: unknown, actor?: string) {
    this.validateSessionId(sessionId);
    const parsed = closeCashRegisterSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Cierre de caja inválido', issues: parsed.error.issues });
    }
    const counted = new Decimal(parsed.data.countedCashDop);
    const repo = this.database.repositories?.pos;
    if (repo) {
      const row = await repo.close(await this.posCompany(), actor, sessionId, counted.toFixed(4), parsed.data.notes);
      if (!row) throw new NotFoundException('Turno abierto no encontrado.');
      return row;
    }
    const session = this.store.posSessions.get(sessionId);
    if (!session || this.store.posOwners.get(sessionId) !== actor) {
      throw new NotFoundException('Sesión de caja POS no encontrada.');
    }
    if (session.status !== 'OPEN') {
      throw new BadRequestException('La sesión de caja POS ya está cerrada.');
    }
    const expected = new Decimal(session.expectedCashDop);
    const diff = counted.minus(expected);

    session.countedCashDop = counted.toFixed(4);
    session.differenceDop = diff.toFixed(4);
    session.notes = parsed.data.notes;
    session.status = 'CLOSED';
    session.closedAt = new Date().toISOString();
    return session;
  }

  private async persistEntry(input: {
    companyId: string;
    entryDate: string;
    sourceType: JournalSourceType;
    referenceId?: string;
    description: string;
    lines: JournalLineInput[];
  }): Promise<StoredJournalEntryRecord> {
    const validation = validateBalancedJournalEntry(input.lines);
    if (!validation.isValid) {
      throw new BadRequestException({
        title: 'Asiento contable desbalanceado',
        errors: validation.errors,
      });
    }

    const companyCodes = new Set(
      (await this.listAccounts(input.companyId)).map((a) => a.code),
    );
    for (const line of input.lines) {
      if (!companyCodes.has(line.accountCode)) {
        throw new BadRequestException(
          `La cuenta ${line.accountCode} no existe en el catálogo contable de la empresa.`,
        );
      }
    }

    const repos = this.database.repositories;
    if (repos) {
      const companyId = await this.database.resolveCompanyId(input.companyId);
      const existingEntries = await repos.journalEntries.listByCompany(companyId);
      const entryNumber = `ASI-${String(existingEntries.length + 1).padStart(6, '0')}`;
      const created = await repos.journalEntries.createWithLines(
        {
          companyId,
          entryNumber,
          entryDate: input.entryDate,
          sourceType: input.sourceType,
          referenceId: input.referenceId ?? null,
          description: input.description,
          totalDebit: new Decimal(validation.totalDebits).toFixed(4),
          totalCredit: new Decimal(validation.totalCredits).toFixed(4),
        },
        input.lines.map((l) => ({
          accountCode: l.accountCode,
          description: l.description ?? null,
          debit: new Decimal(l.debit ?? '0').toFixed(4),
          credit: new Decimal(l.credit ?? '0').toFixed(4),
        })),
      );
      return {
        id: created.id,
        companyId: created.companyId,
        entryNumber: created.entryNumber,
        entryDate: created.entryDate,
        sourceType: created.sourceType,
        referenceId: created.referenceId ?? undefined,
        description: created.description,
        lines: created.lines.map((l) => ({
          accountCode: l.accountCode,
          description: l.description ?? undefined,
          debit: new Decimal(l.debit).toFixed(2),
          credit: new Decimal(l.credit).toFixed(2),
        })),
        totalDebit: new Decimal(created.totalDebit).toFixed(2),
        totalCredit: new Decimal(created.totalCredit).toFixed(2),
        createdAt: created.createdAt.toISOString(),
      };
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
