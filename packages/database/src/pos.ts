import { and, eq, isNull, sql } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  auditLogs, chartOfAccounts, companies, journalEntries, journalEntryLines,
  posCashSessions as sessions, posReceipts as receipts,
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
  const { requestKey, requestHash, itemsJson, ...data } = row;
  return { ...data, items: itemsJson };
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
      return row;
    },

    async receipt(companyId: string, actor: string | undefined, number: string) {
      const [row] = await db.select({ receipt: receipts }).from(receipts)
        .innerJoin(sessions, eq(sessions.id, receipts.sessionId))
        .where(and(scope(companyId, actor), eq(receipts.companyId, companyId),
          eq(receipts.receiptNumber, number)));
      return row && ticket(row.receipt);
    },

    checkout(sale: Sale, actor: string | undefined, lines: Line[],
      render: (number: string) => { ticket58mm: string; ticket80mm: string }) {
      return db.transaction(async tx => {
        const { companyId, sessionId, grandTotal, requestKey } = sale;
        // Serialize numbering and retries across terminals belonging to this company.
        await tx.select({ id: companies.id }).from(companies).where(eq(companies.id, companyId)).for('update');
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
        const [seq] = await tx.select({
          next: sql<string>`coalesce(max(substring(${receipts.receiptNumber} from '^POS-([0-9]+)$')::numeric),0)+1`,
        }).from(receipts).where(eq(receipts.companyId, companyId));
        const receiptNumber = 'POS-' + String(seq!.next).padStart(6, '0');
        const [entry] = await tx.insert(journalEntries).values({
          companyId, entryNumber: 'AS-' + receiptNumber, sourceType: 'POS', referenceId: receiptNumber,
          description: 'Venta POS ' + receiptNumber, entryDate: sale.createdAt.toISOString().slice(0, 10),
          totalDebit: grandTotal, totalCredit: grandTotal,
        }).returning();
        const journalEntryId = entry!.id;
        await tx.insert(journalEntryLines).values(lines.map(line => ({ ...line, journalEntryId })));
        const [row] = await tx.insert(receipts).values({
          ...sale, receiptNumber, journalEntryId, ...render(receiptNumber),
        }).returning();
        if (sale.paymentMethod === 'CASH') {
          await tx.update(sessions).set({
            cashSalesDop: sql`${sessions.cashSalesDop} + ${grandTotal}`,
            expectedCashDop: sql`${sessions.expectedCashDop} + ${grandTotal}`,
          }).where(eq(sessions.id, sessionId));
        }
        await tx.insert(auditLogs).values({
          companyId, actorUserId: actor, module: 'pos', entityType: 'pos_receipt', entityId: sale.id,
          action: 'CREATE', metadata: { sessionId, receiptNumber, journalEntryId, grandTotal },
        });
        return ticket(row!);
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
