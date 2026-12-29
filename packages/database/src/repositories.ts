import { and, desc, eq } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  auditLogs,
  chartOfAccounts,
  companies,
  customers,
  employees,
  items,
  suppliers,
} from './schema/index.js';

export type RubroRepositories = ReturnType<typeof createRubroRepositories>;

/**
 * Capa de repositorios tipados sobre Drizzle ORM para persistencia real en PostgreSQL.
 */
export function createRubroRepositories(db: RubroDatabase) {
  return {
    companies: {
      findById: async (id: string) => {
        const [row] = await db.select().from(companies).where(eq(companies.id, id)).limit(1);
        return row ?? null;
      },
      findByTaxId: async (taxId: string) => {
        const [row] = await db.select().from(companies).where(eq(companies.taxId, taxId)).limit(1);
        return row ?? null;
      },
      create: async (input: typeof companies.$inferInsert) => {
        const [row] = await db.insert(companies).values(input).returning();
        return row!;
      },
    },

    customers: {
      listByCompany: (companyId: string) =>
        db.select().from(customers).where(eq(customers.companyId, companyId)),
      findById: async (companyId: string, id: string) => {
        const [row] = await db
          .select()
          .from(customers)
          .where(and(eq(customers.companyId, companyId), eq(customers.id, id)))
          .limit(1);
        return row ?? null;
      },
      create: async (input: typeof customers.$inferInsert) => {
        const [row] = await db.insert(customers).values(input).returning();
        return row!;
      },
    },

    items: {
      listByCompany: (companyId: string) =>
        db.select().from(items).where(eq(items.companyId, companyId)),
      create: async (input: typeof items.$inferInsert) => {
        const [row] = await db.insert(items).values(input).returning();
        return row!;
      },
    },

    suppliers: {
      listByCompany: (companyId: string) =>
        db.select().from(suppliers).where(eq(suppliers.companyId, companyId)),
      create: async (input: typeof suppliers.$inferInsert) => {
        const [row] = await db.insert(suppliers).values(input).returning();
        return row!;
      },
    },

    employees: {
      listByCompany: (companyId: string) =>
        db.select().from(employees).where(eq(employees.companyId, companyId)),
      create: async (input: typeof employees.$inferInsert) => {
        const [row] = await db.insert(employees).values(input).returning();
        return row!;
      },
    },

    chartOfAccounts: {
      listByCompany: (companyId: string) =>
        db.select().from(chartOfAccounts).where(eq(chartOfAccounts.companyId, companyId)),
      create: async (input: typeof chartOfAccounts.$inferInsert) => {
        const [row] = await db.insert(chartOfAccounts).values(input).returning();
        return row!;
      },
    },

    auditLogs: {
      append: async (input: typeof auditLogs.$inferInsert) => {
        const [row] = await db.insert(auditLogs).values(input).returning();
        return row!;
      },
      listByCompany: (companyId: string, limit = 50) =>
        db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.companyId, companyId))
          .orderBy(desc(auditLogs.createdAt))
          .limit(limit),
    },
  };
}
