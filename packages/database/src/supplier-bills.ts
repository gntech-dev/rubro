import { and, desc, eq, inArray } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  auditLogs, items, supplierBillLines as lines, supplierBills as bills, suppliers,
} from './schema/index.js';

export function supplierBillRepository(db: RubroDatabase) {
  return {
    async create(
      bill: typeof bills.$inferInsert & { id: string },
      details: Omit<typeof lines.$inferInsert, 'billId'>[],
      actorUserId?: string,
    ) {
      return db.transaction(async tx => {
        const { companyId, supplierId, vendorFiscalSequence } = bill;
        const [supplier] = await tx.select({ id: suppliers.id }).from(suppliers)
          .where(and(eq(suppliers.id, supplierId), eq(suppliers.companyId, companyId))).for('update');
        if (!supplier) return 'invalid';
        if (vendorFiscalSequence) {
          const [duplicate] = await tx.select({ id: bills.id }).from(bills).where(and(
            eq(bills.companyId, companyId), eq(bills.supplierId, supplierId),
            eq(bills.vendorFiscalSequence, vendorFiscalSequence),
          )).limit(1);
          if (duplicate) return 'duplicate';
        }
        const ids = [...new Set(details.flatMap(line => line.itemId ? [line.itemId] : []))];
        if (ids.length) {
          const catalog = await tx.select({ id: items.id }).from(items)
            .where(and(eq(items.companyId, companyId), inArray(items.id, ids)));
          if (catalog.length !== ids.length) return 'invalid';
        }
        await tx.insert(bills).values(bill);
        await tx.insert(lines).values(details.map(line => ({ ...line, billId: bill.id })));
        await tx.insert(auditLogs).values({
          companyId, actorUserId, module: 'purchasing', entityType: 'supplier_bill',
          entityId: bill.id, action: 'CREATE', metadata: { supplierId, vendorFiscalSequence, status: bill.status },
        });
        return 'created';
      });
    },

    async list(companyId: string, id?: string) {
      const rows = await db.select({
        bill: bills, taxId: suppliers.taxId, paymentTermsDays: suppliers.paymentTermsDays,
      }).from(bills).innerJoin(suppliers, eq(suppliers.id, bills.supplierId))
        .where(and(eq(bills.companyId, companyId), id ? eq(bills.id, id) : undefined))
        .orderBy(desc(bills.createdAt));
      if (!rows.length) return [];
      const details = await db.select().from(lines)
        .where(inArray(lines.billId, rows.map(row => row.bill.id)));
      const groups = new Map<string, (typeof details)>();
      for (const line of details) {
        const group = groups.get(line.billId) ?? [];
        group.push(line);
        groups.set(line.billId, group);
      }
      return rows.map(row => ({ ...row, lines: groups.get(row.bill.id) ?? [] }));
    },
  };
}
