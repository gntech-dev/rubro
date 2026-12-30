import { and, desc, eq, inArray } from 'drizzle-orm';
import { Money } from '@rubro/core-domain';
import type { RubroDatabase } from './client.js';
import {
  customers, items, posCashSessions, posHeldCarts as carts, stockBalances, warehouses,
  type HeldLine,
} from './schema/index.js';

type Draft = {
  sessionId: string;
  label: string;
  replaceId?: string;
  customerId?: string;
  warehouseId?: string;
  discountReason?: string;
  lines: Pick<HeldLine, 'itemId' | 'quantity' | 'discount'>[];
};

export function ownedCart(companyId: string, cashierId: string, id: string) {
  return and(eq(carts.companyId, companyId), eq(carts.cashierId, cashierId), eq(carts.id, id));
}

export function heldCartRepository(db: RubroDatabase) {
  return {
    list(companyId: string, cashierId: string) {
      return db.select().from(carts).where(and(eq(carts.companyId, companyId), eq(carts.cashierId, cashierId)))
        .orderBy(desc(carts.createdAt));
    },
    async discard(companyId: string, cashierId: string, id: string) {
      const [removed] = await db.delete(carts).where(ownedCart(companyId, cashierId, id)).returning({ id: carts.id });
      return removed;
    },
    // Resuming is a read. Keep the snapshot until a checkout commits, or the owner replaces/discards it.
    access(companyId: string, cashierId: string, sessionId: string, input: Draft | { id: string }) {
      return db.transaction(async tx => {
        const [session] = await tx.select().from(posCashSessions).where(and(
          eq(posCashSessions.id, sessionId), eq(posCashSessions.companyId, companyId),
          eq(posCashSessions.cashierUserId, cashierId), eq(posCashSessions.status, 'OPEN'),
        )).for('share');
        if (!session) return 'missing' as const;
        const draft = 'id' in input
          ? (await tx.select().from(carts).where(ownedCart(companyId, cashierId, input.id)).for('share'))[0]
          : input;
        if (!draft) return 'missing' as const;
        const { warehouseId, customerId } = draft;
        if (customerId) {
          const [customer] = await tx.select().from(customers).where(and(eq(customers.id, customerId),
            eq(customers.companyId, companyId), eq(customers.isActive, true)));
          if (!customer) return 'customer' as const;
        }
        if (warehouseId) {
          const [warehouse] = await tx.select().from(warehouses).where(and(eq(warehouses.id, warehouseId),
            eq(warehouses.companyId, companyId), eq(warehouses.isActive, true)));
          if (!warehouse) return 'warehouse' as const;
        }
        const ids = draft.lines.map(line => line.itemId);
        const catalog = await tx.select().from(items).where(and(eq(items.companyId, companyId),
          eq(items.isActive, true), inArray(items.id, ids)));
        const balances = warehouseId ? await tx.select().from(stockBalances).where(and(
          eq(stockBalances.companyId, companyId), eq(stockBalances.warehouseId, warehouseId),
          inArray(stockBalances.itemId, ids))) : [];
        const lines: HeldLine[] = [];
        const changed: string[] = [];
        for (const line of draft.lines) {
          const item = catalog.find(i => i.id === line.itemId);
          if (!item) return 'catalog' as const;
          const balance = balances.find(b => b.itemId === item.id);
          if (item.itemType === 'PRODUCT' && (!balance || Money.from(balance.quantityOnHand).amount.lt(line.quantity))) {
            return 'stock' as const;
          }
          const { name, unitPrice, taxCategory, priceIncludesTax } = item;
          if ('unitPrice' in line && (line.unitPrice !== unitPrice || line.taxCategory !== taxCategory ||
              line.priceIncludesTax !== priceIncludesTax)) changed.push(name);
          lines.push({ ...line, name, unitPrice, taxCategory, priceIncludesTax });
        }
        if ('id' in draft) return { ...draft, lines, changed };
        // Rotate the id on replacement so an older tab cannot charge the newer revision.
        const { replaceId, ...data } = draft;
        if (replaceId) {
          const [old] = await tx.delete(carts).where(ownedCart(companyId, cashierId, replaceId)).returning();
          if (!old) return 'missing' as const;
        }
        const [saved] = await tx.insert(carts).values({ ...data, lines, companyId, cashierId }).returning();
        return { ...saved!, changed };
      });
    },
  };
}
