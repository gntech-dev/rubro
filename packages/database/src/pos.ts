import { posDocumentType, validateDominicanTaxId } from '@rubro/locale-do';
import { allocateNextFiscalSequence, SequenceUnavailable } from './fiscal-sequence.js';
import { ownedCart } from './held-carts.js';
import { Money } from '@rubro/core-domain';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  invoices, invoiceLines, customers, inventoryLedger, inventoryLots, items, stockBalances, warehouses,
  auditLogs, chartOfAccounts, companies, journalEntries, journalEntryLines,
  posCashSessions as sessions, posReceipts as receipts, posHeldCarts,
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
  return { ...data, items: itemsJson, payments: paymentsJson };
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

    async receipt(companyId: string, actor: string | undefined, number: string) {
      const [row] = await db.select({ receipt: receipts }).from(receipts)
        .innerJoin(sessions, eq(sessions.id, receipts.sessionId))
        .where(and(scope(companyId, actor), eq(receipts.companyId, companyId),
          eq(receipts.receiptNumber, number)));
      return row && ticket(row.receipt);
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
  };
}
