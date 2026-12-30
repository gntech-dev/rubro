import { posDocumentType, validateDominicanTaxId } from '@rubro/locale-do';
import { allocateNextFiscalSequence, SequenceUnavailable } from './fiscal-sequence.js';
import { ownedCart } from './held-carts.js';
import { Money, returnShare } from '@rubro/core-domain';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  invoices, invoiceLines, customers, inventoryLedger, inventoryLots, items, stockBalances, warehouses,
  auditLogs, chartOfAccounts, companies, journalEntries, journalEntryLines,
  posCashSessions as sessions, posReceipts as receipts, posHeldCarts, posReturns,
  type PosReturnLine,
} from './schema/index.js';

type Session = typeof sessions.$inferInsert;
type Receipt = typeof receipts.$inferInsert;
type Sale = Omit<Receipt, 'receiptNumber' | 'ticket58mm' | 'ticket80mm'> & {
  id: string;
  createdAt: Date;
};
type Line = Omit<typeof journalEntryLines.$inferInsert, 'journalEntryId'>;

function scope(companyId: string, actor?: string) {
  return and(eq(sessions.companyId, companyId),
    actor ? eq(sessions.cashierUserId, actor) : isNull(sessions.cashierUserId));
}

function ticket(row: typeof receipts.$inferSelect) {
  const { requestKey, requestHash, itemsJson, paymentsJson, ...data } = row;
  return { ...data, items: itemsJson, payments: paymentsJson, returns: [] as Array<Record<string, unknown>>, returnedByLine: {} as Record<number, number> };
}

type CatalogCart = {
  warehouseId?: string;
  items: Array<{
    itemId?: string; sku?: string; name: string; unitPrice: string; quantity: string;
    taxRatePercent: string; priceIncludesTax?: boolean;
  }>;
};

// Validate and lock every line before modifying stock. A rejected sale must leave no partial dispatch.
async function dispatch(tx: Parameters<Parameters<RubroDatabase['transaction']>[0]>[0],
  sale: Sale, cart: CatalogCart) {
  const { companyId } = sale;
  const { warehouseId } = cart;
  const movements = [];
  const seen = new Set<string>();
  let cost = Money.zero();
  if (warehouseId) {
    const [warehouse] = await tx.select().from(warehouses).where(and(
      eq(warehouses.companyId, companyId), eq(warehouses.id, warehouseId), eq(warehouses.isActive, true),
    )).for('share');
    if (!warehouse) return 'stock' as const;
  }
  for (const line of [...cart.items].sort((a, b) => a.itemId!.localeCompare(b.itemId!))) {
    const itemId = line.itemId!;
    if (seen.has(itemId)) return 'catalog' as const;
    seen.add(itemId);
    const [item] = await tx.select().from(items).where(and(
      eq(items.companyId, companyId), eq(items.id, itemId), eq(items.isActive, true),
    )).for('share');
    if (!item || item.name !== line.name || item.sku !== line.sku ||
        !Money.from(item.unitPrice).amount.eq(line.unitPrice) ||
        item.priceIncludesTax !== !!line.priceIncludesTax ||
        Number(line.taxRatePercent) !== ({ STANDARD: 18, REDUCED: 16, EXEMPT: 0, ZERO: 0 })[item.taxCategory]) {
      return 'catalog' as const;
    }
    if (item.itemType === 'SERVICE') continue;
    if (!warehouseId) return 'stock' as const;
    const [balance] = await tx.select().from(stockBalances).where(and(
      eq(stockBalances.companyId, companyId), eq(stockBalances.warehouseId, warehouseId),
      eq(stockBalances.itemId, itemId),
    )).for('update');
    if (!balance) return 'stock' as const;
    const remaining = Money.from(balance.quantityOnHand).amount.minus(line.quantity);
    if (remaining.lt(0)) return 'stock' as const;
    cost = cost.add(Money.from(balance.averageUnitCost).multiply(line.quantity));
    movements.push({ balance, remaining, itemId, warehouseId, quantity: line.quantity });
  }
  for (const { balance, remaining, itemId, warehouseId, quantity } of movements) {
    await tx.update(stockBalances).set({ quantityOnHand: remaining.toFixed(4), updatedAt: new Date() })
      .where(eq(stockBalances.id, balance.id));
    const lots = await tx.select().from(inventoryLots).where(and(
      eq(inventoryLots.companyId, companyId), eq(inventoryLots.warehouseId, warehouseId),
      eq(inventoryLots.itemId, itemId), gt(inventoryLots.remainingQuantity, '0'),
    )).orderBy(inventoryLots.expirationDate, inventoryLots.createdAt, inventoryLots.id).for('update');
    let pending = Money.from(quantity).amount;
    const record = (qty: string, lotCode?: string) => tx.insert(inventoryLedger).values({
      companyId, warehouseId, itemId, movementType: 'SALE_DISPATCH', quantityDelta: '-' + qty,
      unitCostApplied: balance.averageUnitCost, balanceQuantityAfter: remaining.plus(pending).toFixed(4),
      averageUnitCostAfter: balance.averageUnitCost, referenceType: 'POS', referenceId: sale.id, lotCode,
    });
    for (const lot of lots) {
      if (pending.isZero()) break;
      const available = Money.from(lot.remainingQuantity).amount;
      const take = available.lt(pending) ? available : pending;
      await tx.update(inventoryLots).set({ remainingQuantity: available.minus(take).toFixed(4) })
        .where(eq(inventoryLots.id, lot.id));
      pending = pending.minus(take);
      await record(take.toFixed(4), lot.lotCode);
    }
    if (pending.gt(0)) {
      const untracked = pending.toFixed(4);
      pending = pending.minus(pending);
      await record(untracked);
    }
  }
  return cost.round(2);
}

export function posRepository(db: RubroDatabase) {
  return {
    open(input: Session, accounts: (typeof chartOfAccounts.$inferInsert)[]) {
      return db.transaction(async tx => {
        const [row] = await tx.insert(sessions).values(input).onConflictDoNothing().returning();
        if (!row) return null;
        await tx.insert(chartOfAccounts).values(accounts).onConflictDoNothing();
        await tx.insert(auditLogs).values({
          companyId: row.companyId, actorUserId: row.cashierUserId, module: 'pos',
          entityType: 'pos_session', entityId: row.id, action: 'CREATE',
          metadata: { registerCode: row.registerCode, opening: row.openingCashDop },
        });
        return row;
      });
    },

    async session(companyId: string, actor: string | undefined, filter: { id: string } | { register: string }) {
      const [row] = await db.select().from(sessions).where(and(scope(companyId, actor),
        'id' in filter ? eq(sessions.id, filter.id) :
          and(eq(sessions.status, 'OPEN'), eq(sessions.registerCode, filter.register))));
      if (!row) return row;
      const sessionReceipts = await db.select({
        paymentMethod: receipts.paymentMethod,
        grandTotal: receipts.grandTotal,
        changeAmount: receipts.changeAmount,
        paymentsJson: receipts.paymentsJson,
      }).from(receipts).where(and(eq(receipts.companyId, companyId), eq(receipts.sessionId, row.id)));
      let cash = Money.zero();
      let card = Money.zero();
      let transfer = Money.zero();
      for (const r of sessionReceipts) {
        if (r.paymentsJson && r.paymentsJson.length > 0) {
          let remainingChange = Money.from(r.changeAmount);
          for (const split of r.paymentsJson) {
            let amt = Money.from(split.amount);
            if (split.method === 'CASH' && remainingChange.amount.gt(0)) {
              const deduct = amt.amount.lt(remainingChange.amount) ? amt : remainingChange;
              amt = amt.subtract(deduct);
              remainingChange = remainingChange.subtract(deduct);
            }
            if (split.method === 'CASH') cash = cash.add(amt);
            else if (split.method === 'CARD') card = card.add(amt);
            else if (split.method === 'TRANSFER') transfer = transfer.add(amt);
          }
        } else if (r.paymentMethod === 'CASH') {
          cash = cash.add(Money.from(r.grandTotal));
        } else if (r.paymentMethod === 'CARD') {
          card = card.add(Money.from(r.grandTotal));
        } else if (r.paymentMethod === 'TRANSFER') {
          transfer = transfer.add(Money.from(r.grandTotal));
        }
      }
      return {
        ...row,
        receiptCount: sessionReceipts.length,
        salesByMethod: {
          CASH: cash.toFixedInternal(),
          CARD: card.toFixedInternal(),
          TRANSFER: transfer.toFixedInternal(),
        },
      };
    },

    async receipt(companyId: string, actor: string | undefined, number: string, anyCashier = false) {
      const [row] = await db.select({ receipt: receipts }).from(receipts)
        .innerJoin(sessions, eq(sessions.id, receipts.sessionId))
        .where(and(
          anyCashier ? eq(sessions.companyId, companyId) : scope(companyId, actor),
          eq(receipts.companyId, companyId),
          eq(receipts.receiptNumber, number),
        ));
      if (!row) return undefined;
      const priorReturns = await db.select().from(posReturns)
        .where(and(eq(posReturns.companyId, companyId), eq(posReturns.receiptId, row.receipt.id)))
        .orderBy(posReturns.createdAt);
      const returnedByLine: Record<number, number> = {};
      for (const ret of priorReturns) {
        for (const line of ret.linesJson ?? []) {
          returnedByLine[line.lineIndex] = (returnedByLine[line.lineIndex] ?? 0) + line.quantity;
        }
      }
      return {
        ...ticket(row.receipt),
        returns: priorReturns.map(({ requestKey: _rk, requestHash: _rh, ...rest }) => rest),
        returnedByLine,
      };
    },

    checkout(sale: Sale, actor: string | undefined, lines: Line[],
      render: (
        number: string,
        company: { legalName: string; taxId: string; address?: string | null; phone?: string | null },
        customer?: { legalName: string; taxId: string | null },
        meta?: { cashierName?: string; registerCode?: string; fiscalNumber?: string | null },
      ) => { ticket58mm: string; ticket80mm: string },
      cart?: CatalogCart, heldCartId?: string, fiscal?: {
        kind: Parameters<typeof posDocumentType>[0];
        lines: {lineTotal: string; lineTax: string; discountAmount?: string}[];
      }) {
      return db.transaction(async tx => {
        const { companyId, sessionId, grandTotal, requestKey } = sale;
        // Serialize numbering and retries across terminals belonging to this company.
        const [company] = await tx.select().from(companies).where(eq(companies.id, companyId)).for('update');
        const [session] = await tx.select().from(sessions)
          .where(and(scope(companyId, actor), eq(sessions.id, sessionId))).for('update');
        if (!session) return 'missing' as const;
        if (requestKey) {
          const [prior] = await tx.select().from(receipts)
            .where(and(eq(receipts.companyId, companyId), eq(receipts.requestKey, requestKey)));
          if (prior) {
            if (prior.sessionId !== sessionId || prior.requestHash !== sale.requestHash) return 'conflict' as const;
            return ticket(prior);
          }
        }
        if (session.status !== 'OPEN') return 'closed' as const;
        const held = heldCartId && actor ? ownedCart(companyId, actor, heldCartId) : undefined;
        if (heldCartId) {
          if (!held || !cart) return 'missing' as const;
          const [saved] = await tx.select().from(posHeldCarts).where(held).for('update');
          if (!saved) return 'heldMissing' as const;
        }
        let customer: { id: string; legalName: string; taxId: string | null } | undefined;
        if (sale.customerId) {
          const [found] = await tx.select({
            id: customers.id,
            legalName: customers.legalName,
            taxId: customers.taxId,
          }).from(customers).where(and(
            eq(customers.companyId, companyId),
            eq(customers.id, sale.customerId),
            eq(customers.isActive, true),
          )).for('share');
          if (!found) return 'customer' as const;
          customer = found;
        }
        if (fiscal && (!company?.isActive || !validateDominicanTaxId(company.taxId).valid ||
          company.legalName.trim().toLowerCase() === 'rubro demo srl' || !requestKey || !cart ||
          (fiscal.kind !== 'CONSUMPTION' && !customer?.taxId))) return 'invalidFiscal' as const;
        const cost = cart ? await dispatch(tx, sale, cart) : Money.zero();
        if (typeof cost === 'string') return cost;
        if (fiscal && cart && company) {
          const documentType = posDocumentType(fiscal.kind, company.electronicInvoicingEnabled);
          const allocated = await allocateNextFiscalSequence(tx, { companyId, documentType, now: sale.createdAt });
          const [invoice] = await tx.insert(invoices).values({
            companyId, customerId: sale.customerId, documentType, eNcf: allocated.formattedNumber,
            emitterTaxId: company.taxId, emitterName: company.legalName,
            status: company.electronicInvoicingEnabled ? 'ISSUED_PENDING_DGII' : 'ACCEPTED',
            subtotal: sale.subtotal, taxTotal: sale.taxTotal, discountTotal: sale.discountTotal,
            grandTotal, issueDate: sale.createdAt, notes: 'POS ' + sale.id,
          }).returning({ id: invoices.id });
          sale.invoiceId = invoice!.id;
          sale.fiscalNumber = allocated.formattedNumber;
          const details = [];
          for (const [index, line] of cart.items.entries()) {
            const [item] = await tx.select().from(items).where(eq(items.id, line.itemId!));
            const amount = fiscal.lines[index]!;
            const gross = Money.from(line.unitPrice).multiply(line.quantity).round(2).amount;
            details.push({
              invoiceId: invoice!.id, lineNumber: index + 1, itemId: item!.id, name: item!.name,
              itemType: item!.itemType, taxCategory: item!.taxCategory, quantity: line.quantity,
              unitPrice: item!.unitPrice, taxableAmount: amount.lineTotal, taxAmount: amount.lineTax,
              discountRatePercent: gross.gt(0) ? Money.from(amount.discountAmount ?? '0').amount.times(100).div(gross).toFixed(4) : '0',
              lineTotal: Money.from(amount.lineTotal).add(Money.from(amount.lineTax)).toFixedInternal(),
            });
          }
          await tx.insert(invoiceLines).values(details);
        }
        const journalTotal = Money.from(grandTotal).add(cost).toFixedInternal();
        if (cost.amount.gt(0)) {
          lines.push(
            { accountCode: '5101', debit: cost.toFixedInternal(), credit: '0', description: 'Costo de ventas POS' },
            { accountCode: '1104', credit: cost.toFixedInternal(), debit: '0', description: 'Salida POS' },
          );
        }
        const [seq] = await tx.select({
          next: sql<string>`coalesce(max(substring(${receipts.receiptNumber} from '^POS-([0-9]+)$')::numeric),0)+1`,
        }).from(receipts).where(eq(receipts.companyId, companyId));
        const receiptNumber = 'POS-' + String(seq!.next).padStart(6, '0');
        const [entry] = await tx.insert(journalEntries).values({
          companyId, entryNumber: 'AS-' + receiptNumber, sourceType: 'POS', referenceId: receiptNumber,
          description: 'Venta POS ' + receiptNumber, entryDate: sale.createdAt.toISOString().slice(0, 10),
          totalDebit: journalTotal, totalCredit: journalTotal,
        }).returning();
        const journalEntryId = entry!.id;
        await tx.insert(journalEntryLines).values(lines.map(line => ({ ...line, journalEntryId })));
        const [row] = await tx.insert(receipts).values({
          ...sale,
          customerId: customer?.id ?? null,
          customerName: customer?.legalName ?? null,
          customerTaxId: customer?.taxId ?? null,
          receiptNumber,
          journalEntryId,
          ...render(receiptNumber, company!, customer, {
            cashierName: session.cashierName,
            registerCode: session.registerCode,
            fiscalNumber: sale.fiscalNumber ?? null,
          }),
        }).returning();
        let cashDelta = Money.zero();
        if (sale.paymentMethod === 'CASH') {
          cashDelta = Money.from(grandTotal);
        } else if (sale.paymentMethod === 'MIXED' && Array.isArray(sale.paymentsJson)) {
          let cashSum = Money.zero();
          for (const split of sale.paymentsJson) {
            if (split.method === 'CASH') cashSum = cashSum.add(Money.from(split.amount));
          }
          const change = Money.from(sale.changeAmount);
          const net = cashSum.amount.gt(change.amount) ? cashSum.subtract(change) : Money.zero();
          cashDelta = net;
        }
        if (cashDelta.amount.gt(0)) {
          const deltaStr = cashDelta.toFixedInternal();
          await tx.update(sessions).set({
            cashSalesDop: sql`${sessions.cashSalesDop} + ${deltaStr}`,
            expectedCashDop: sql`${sessions.expectedCashDop} + ${deltaStr}`,
          }).where(eq(sessions.id, sessionId));
        }
        await tx.insert(auditLogs).values({
          companyId, actorUserId: actor, module: 'pos', entityType: 'pos_receipt', entityId: sale.id,
          action: 'CREATE',
          metadata: {
            sessionId,
            receiptNumber,
            journalEntryId,
            grandTotal,
            paymentMethod: sale.paymentMethod,
            cashDelta: cashDelta.toFixedInternal(),
            payments: sale.paymentsJson ?? [],
            customerId: customer?.id ?? null,
            customerName: customer?.legalName ?? null,
            discountTotal: sale.discountTotal ?? '0.0000',
            discountReason: sale.discountReason ?? null,
            discountAuthorizedBy: sale.discountAuthorizedBy ?? null,
          },
        });
        if (held) await tx.delete(posHeldCarts).where(held);
        return ticket(row!);
      }).catch((error: unknown) => {
        if (error instanceof SequenceUnavailable) return 'sequence' as const;
        throw error;
      });
    },

    close(companyId: string, actor: string | undefined, id: string, counted: string, notes?: string) {
      return db.transaction(async tx => {
        const [row] = await tx.update(sessions).set({
          status: 'CLOSED', closedAt: new Date(), countedCashDop: counted, notes,
          differenceDop: sql`${counted}::numeric - ${sessions.expectedCashDop}`,
        }).where(and(scope(companyId, actor), eq(sessions.id, id), eq(sessions.status, 'OPEN'))).returning();
        if (!row) return null;
        await tx.insert(auditLogs).values({
          companyId, actorUserId: actor, module: 'pos', entityType: 'pos_session', entityId: id,
          action: 'UPDATE', metadata: { status: row.status, counted, difference: row.differenceDop },
        });
        return row;
      });
    },

    async listReturns(companyId: string, receiptNumber?: string) {
      const whereClause = receiptNumber
        ? and(eq(posReturns.companyId, companyId), eq(posReturns.receiptNumber, receiptNumber))
        : eq(posReturns.companyId, companyId);
      const rows = await db.select().from(posReturns)
        .where(whereClause)
        .orderBy(desc(posReturns.createdAt))
        .limit(100);
      return rows.map(({ requestKey: _rk, requestHash: _rh, ...rest }) => rest);
    },

    createReturn(input: {
      companyId: string;
      receiptNumber: string;
      returnType: 'PARTIAL' | 'VOID';
      reason: string;
      lines?: Array<{ lineIndex: number; quantity: number }>;
      refundSessionId?: string;
      authorizedBy: string;
      authorizedByName: string;
      requestKey?: string;
      requestHash?: string;
      createdAt?: Date;
    }) {
      return db.transaction(async tx => {
        const {
          companyId, receiptNumber, returnType, reason, authorizedBy, authorizedByName,
          requestKey, requestHash,
        } = input;
        const createdAt = input.createdAt ?? new Date();

        // Serialize return numbering, idempotency, and concurrent returns on this company/receipt.
        await tx.select({ id: companies.id }).from(companies).where(eq(companies.id, companyId)).for('update');

        if (requestKey) {
          const [prior] = await tx.select().from(posReturns)
            .where(and(eq(posReturns.companyId, companyId), eq(posReturns.requestKey, requestKey)));
          if (prior) {
            if (prior.receiptNumber !== receiptNumber || prior.requestHash !== requestHash) {
              return 'conflict' as const;
            }
            const { requestKey: _rk, requestHash: _rh, ...rest } = prior;
            return { ...rest, idempotentReplay: true };
          }
        }

        const [receipt] = await tx.select().from(receipts)
          .where(and(eq(receipts.companyId, companyId), eq(receipts.receiptNumber, receiptNumber)))
          .for('update');
        if (!receipt) return 'missing' as const;

        const [originSession] = await tx.select().from(sessions)
          .where(and(eq(sessions.companyId, companyId), eq(sessions.id, receipt.sessionId)))
          .for('update');

        const priorReturns = await tx.select().from(posReturns)
          .where(and(eq(posReturns.companyId, companyId), eq(posReturns.receiptId, receipt.id)));

        const returnedByLine = new Map<number, number>();
        const refundedByMethod: Record<'CASH' | 'CARD' | 'TRANSFER', Money> = {
          CASH: Money.zero(),
          CARD: Money.zero(),
          TRANSFER: Money.zero(),
        };
        for (const ret of priorReturns) {
          for (const line of ret.linesJson ?? []) {
            returnedByLine.set(line.lineIndex, (returnedByLine.get(line.lineIndex) ?? 0) + line.quantity);
          }
          for (const p of ret.refundPaymentsJson ?? []) {
            refundedByMethod[p.method] = refundedByMethod[p.method].add(Money.from(p.amount));
          }
        }

        const rawItems = receipt.itemsJson ?? [];
        const requestedLines: Array<{ lineIndex: number; quantity: number }> = [];
        if (returnType === 'VOID') {
          for (let i = 0; i < rawItems.length; i++) {
            const raw = rawItems[i];
            if (!raw || typeof raw.quantity !== 'string' || !/^\d+$/.test(raw.quantity)) continue;
            const sold = Number(raw.quantity);
            const already = returnedByLine.get(i) ?? 0;
            const remaining = sold - already;
            if (remaining > 0) {
              requestedLines.push({ lineIndex: i, quantity: remaining });
            }
          }
          if (requestedLines.length === 0) return 'alreadyReturned' as const;
        } else {
          if (!input.lines || input.lines.length === 0) return 'invalidLine' as const;
          const seenIndexes = new Set<number>();
          for (const reqLine of input.lines) {
            if (!Number.isSafeInteger(reqLine.lineIndex) || reqLine.lineIndex < 0 ||
                !Number.isSafeInteger(reqLine.quantity) || reqLine.quantity <= 0 ||
                seenIndexes.has(reqLine.lineIndex)) {
              return 'invalidLine' as const;
            }
            seenIndexes.add(reqLine.lineIndex);
            requestedLines.push(reqLine);
          }
        }

        let totalSub = Money.zero();
        let totalTax = Money.zero();
        let totalDiscount = Money.zero();
        const returnLines: PosReturnLine[] = [];

        for (const reqLine of requestedLines) {
          const itemLine = rawItems[reqLine.lineIndex];
          if (!itemLine) return 'invalidLine' as const;
          const { quantity, lineTotal, lineTax, discountAmount } = itemLine;
          if (typeof quantity !== 'string' || !/^\d+$/.test(quantity) ||
              typeof lineTotal !== 'string' || typeof lineTax !== 'string' ||
              (discountAmount !== undefined && typeof discountAmount !== 'string')) {
            return 'incompatible' as const;
          }
          const already = returnedByLine.get(reqLine.lineIndex) ?? 0;
          if (BigInt(already) + BigInt(reqLine.quantity) > BigInt(quantity)) {
            return 'exceedsBalance' as const;
          }
          const share = returnShare({ quantity, lineTotal, lineTax, discountAmount }, reqLine.quantity, already);
          totalSub = totalSub.add(Money.from(share.subtotal));
          totalTax = totalTax.add(Money.from(share.taxTotal));
          totalDiscount = totalDiscount.add(Money.from(share.discount));
          returnLines.push({
            lineIndex: reqLine.lineIndex,
            itemId: typeof itemLine.itemId === 'string' ? itemLine.itemId : undefined,
            sku: typeof itemLine.sku === 'string' ? itemLine.sku : undefined,
            name: typeof itemLine.name === 'string' ? itemLine.name : 'Artículo',
            quantity: reqLine.quantity,
            subtotal: share.subtotal,
            taxTotal: share.taxTotal,
            discount: share.discount,
            grandTotal: share.grandTotal,
          });
        }

        const totalGrand = totalSub.add(totalTax).round(2);

        // Compute remaining refundable amounts per payment method from the original receipt.
        const paidByMethod: Record<'CASH' | 'CARD' | 'TRANSFER', Money> = {
          CASH: Money.zero(),
          CARD: Money.zero(),
          TRANSFER: Money.zero(),
        };
        if (receipt.paymentsJson && receipt.paymentsJson.length > 0) {
          let remainingChange = Money.from(receipt.changeAmount);
          for (const split of receipt.paymentsJson) {
            let amt = Money.from(split.amount);
            if (split.method === 'CASH' && remainingChange.amount.gt(0)) {
              const deduct = amt.amount.lt(remainingChange.amount) ? amt : remainingChange;
              amt = amt.subtract(deduct);
              remainingChange = remainingChange.subtract(deduct);
            }
            paidByMethod[split.method] = paidByMethod[split.method].add(amt);
          }
        } else if (receipt.paymentMethod === 'CASH') {
          paidByMethod.CASH = Money.from(receipt.grandTotal);
        } else if (receipt.paymentMethod === 'CARD') {
          paidByMethod.CARD = Money.from(receipt.grandTotal);
        } else if (receipt.paymentMethod === 'TRANSFER') {
          paidByMethod.TRANSFER = Money.from(receipt.grandTotal);
        }

        let toAllocate = totalGrand;
        const refundSplits: Array<{ method: 'CASH' | 'CARD' | 'TRANSFER'; amount: string }> = [];
        for (const method of ['CASH', 'CARD', 'TRANSFER'] as const) {
          if (!toAllocate.amount.gt(0)) break;
          const remainingForMethod = paidByMethod[method].subtract(refundedByMethod[method]);
          if (!remainingForMethod.amount.gt(0)) continue;
          const take = remainingForMethod.amount.lt(toAllocate.amount) ? remainingForMethod : toAllocate;
          refundSplits.push({ method, amount: take.round(2).toFixedInternal() });
          toAllocate = toAllocate.subtract(take);
        }
        if (toAllocate.amount.gt(0)) {
          // Fallback in case legacy receipt had non-standard payment metadata
          const fallbackMethod: 'CASH' | 'CARD' | 'TRANSFER' =
            receipt.paymentMethod === 'CARD' ? 'CARD'
              : receipt.paymentMethod === 'TRANSFER' ? 'TRANSFER'
                : 'CASH';
          const existing = refundSplits.find(s => s.method === fallbackMethod);
          if (existing) {
            existing.amount = Money.from(existing.amount).add(toAllocate).round(2).toFixedInternal();
          } else {
            refundSplits.push({ method: fallbackMethod, amount: toAllocate.round(2).toFixedInternal() });
          }
        }

        const refundMethod = refundSplits.length === 1 ? refundSplits[0]!.method : 'MIXED';
        const refundCash = refundSplits
          .filter(s => s.method === 'CASH')
          .reduce((acc, s) => acc.add(Money.from(s.amount)), Money.zero());
        const refundElectronic = refundSplits
          .filter(s => s.method !== 'CASH')
          .reduce((acc, s) => acc.add(Money.from(s.amount)), Money.zero());

        // Allocate return number (DEV-000001)
        const [seq] = await tx.select({
          next: sql<string>`coalesce(max(substring(${posReturns.returnNumber} from '^DEV-([0-9]+)$')::numeric),0)+1`,
        }).from(posReturns).where(eq(posReturns.companyId, companyId));
        const returnNumber = 'DEV-' + String(seq!.next).padStart(6, '0');
        const returnId = crypto.randomUUID();

        // Reverse inventory for catalog PRODUCT lines dispatched from this POS receipt.
        let costReversed = Money.zero();
        const dispatchRows = await tx.select().from(inventoryLedger).where(and(
          eq(inventoryLedger.companyId, companyId),
          eq(inventoryLedger.referenceType, 'POS'),
          eq(inventoryLedger.referenceId, receipt.id),
          eq(inventoryLedger.movementType, 'SALE_DISPATCH'),
        ));

        for (const retLine of returnLines) {
          if (!retLine.itemId) continue;
          const dispatchForItem = dispatchRows.find(d => d.itemId === retLine.itemId);
          if (!dispatchForItem) continue; // Service or non-tracked item
          const [balance] = await tx.select().from(stockBalances).where(and(
            eq(stockBalances.companyId, companyId),
            eq(stockBalances.warehouseId, dispatchForItem.warehouseId),
            eq(stockBalances.itemId, retLine.itemId),
          )).for('update');
          if (!balance) continue;

          const newQty = Money.from(balance.quantityOnHand).amount.plus(retLine.quantity);
          await tx.update(stockBalances).set({
            quantityOnHand: newQty.toFixed(4),
            updatedAt: createdAt,
          }).where(eq(stockBalances.id, balance.id));

          const unitCost = Money.from(dispatchForItem.unitCostApplied);
          costReversed = costReversed.add(unitCost.multiply(retLine.quantity));

          await tx.insert(inventoryLedger).values({
            companyId,
            warehouseId: dispatchForItem.warehouseId,
            itemId: retLine.itemId,
            movementType: 'RETURN_IN',
            quantityDelta: Money.from(retLine.quantity).toFixedInternal(),
            unitCostApplied: dispatchForItem.unitCostApplied,
            balanceQuantityAfter: newQty.toFixed(4),
            averageUnitCostAfter: balance.averageUnitCost,
            referenceType: 'POS_RETURN',
            referenceId: returnId,
            notes: `${returnNumber} (${receiptNumber}): ${reason}`,
          });
        }
        const costReversedRounded = costReversed.round(2);

        // Balanced reversing journal entry.
        const jLines: Line[] = [
          {
            accountCode: '4101',
            debit: totalSub.round(2).toFixedInternal(),
            credit: '0',
            description: `Devolución POS ${returnNumber} (${receiptNumber})`,
          },
        ];
        if (totalTax.amount.gt(0)) {
          jLines.push({
            accountCode: '2102',
            debit: totalTax.round(2).toFixedInternal(),
            credit: '0',
            description: `Reversa ITBIS ${returnNumber}`,
          });
        }
        if (refundCash.amount.gt(0)) {
          jLines.push({
            accountCode: '1101',
            debit: '0',
            credit: refundCash.round(2).toFixedInternal(),
            description: `Reembolso efectivo ${returnNumber}`,
          });
        }
        if (refundElectronic.amount.gt(0)) {
          jLines.push({
            accountCode: '1102',
            debit: '0',
            credit: refundElectronic.round(2).toFixedInternal(),
            description: `Reembolso tarjeta/transferencia ${returnNumber}`,
          });
        }
        if (costReversedRounded.amount.gt(0)) {
          jLines.push(
            {
              accountCode: '1104',
              debit: costReversedRounded.toFixedInternal(),
              credit: '0',
              description: `Reingreso inventario ${returnNumber}`,
            },
            {
              accountCode: '5101',
              debit: '0',
              credit: costReversedRounded.toFixedInternal(),
              description: `Reversa costo de ventas ${returnNumber}`,
            },
          );
        }

        const journalTotal = totalGrand.add(costReversedRounded).toFixedInternal();
        const [entry] = await tx.insert(journalEntries).values({
          companyId,
          entryNumber: 'AS-' + returnNumber,
          sourceType: 'POS',
          referenceId: returnNumber,
          description: `${returnType === 'VOID' ? 'Anulación' : 'Devolución'} POS ${returnNumber} de ${receiptNumber}`,
          entryDate: createdAt.toISOString().slice(0, 10),
          totalDebit: journalTotal,
          totalCredit: journalTotal,
        }).returning();
        await tx.insert(journalEntryLines).values(jLines.map(l => ({ ...l, journalEntryId: entry!.id })));

        // Drawer impact: never mutate a CLOSED session!
        // If original session is OPEN, decrement it; if CLOSED and an explicit OPEN refundSessionId was provided, decrement that.
        let targetSessionId: string | null = null;
        if (originSession && originSession.status === 'OPEN') {
          targetSessionId = originSession.id;
        } else if (input.refundSessionId) {
          const [activeSession] = await tx.select().from(sessions).where(and(
            eq(sessions.companyId, companyId),
            eq(sessions.id, input.refundSessionId),
            eq(sessions.status, 'OPEN'),
          )).for('update');
          if (activeSession) targetSessionId = activeSession.id;
        }
        if (targetSessionId && refundCash.amount.gt(0)) {
          const cashStr = refundCash.round(2).toFixedInternal();
          await tx.update(sessions).set({
            cashSalesDop: sql`${sessions.cashSalesDop} - ${cashStr}`,
            expectedCashDop: sql`${sessions.expectedCashDop} - ${cashStr}`,
          }).where(eq(sessions.id, targetSessionId));
        }

        const [created] = await tx.insert(posReturns).values({
          id: returnId,
          companyId,
          receiptId: receipt.id,
          receiptNumber: receipt.receiptNumber,
          returnNumber,
          returnType,
          reason,
          sessionId: receipt.sessionId,
          refundSessionId: targetSessionId,
          authorizedBy,
          authorizedByName,
          journalEntryId: entry!.id,
          subtotal: totalSub.round(2).toFixedInternal(),
          taxTotal: totalTax.round(2).toFixedInternal(),
          discountTotal: totalDiscount.round(2).toFixedInternal(),
          grandTotal: totalGrand.toFixedInternal(),
          refundMethod,
          refundPaymentsJson: refundSplits,
          linesJson: returnLines,
          costReversed: costReversedRounded.toFixedInternal(),
          requestKey: requestKey ?? null,
          requestHash: requestHash ?? null,
          createdAt,
        }).returning();

        await tx.insert(auditLogs).values({
          companyId,
          actorUserId: authorizedBy,
          module: 'pos',
          entityType: 'pos_return',
          entityId: created!.id,
          action: returnType === 'VOID' ? 'VOID' : 'CREATE',
          metadata: {
            returnNumber,
            receiptNumber,
            receiptId: receipt.id,
            returnType,
            reason,
            authorizedByName,
            grandTotal: totalGrand.toFixedInternal(),
            refundMethod,
            refundPayments: refundSplits,
            costReversed: costReversedRounded.toFixedInternal(),
            journalEntryId: entry!.id,
            originSessionStatus: originSession?.status ?? null,
            drawerSessionAdjusted: targetSessionId,
          },
        });

        const { requestKey: _rk, requestHash: _rh, ...rest } = created!;
        return { ...rest, idempotentReplay: false };
      });
    },
  };
}
