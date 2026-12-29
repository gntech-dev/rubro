import { and, desc, eq } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  auditLogs,
  chartOfAccounts,
  companies,
  customers,
  employees,
  fiscalSequences,
  items,
  suppliers,
} from './schema/index.js';

export type RubroRepositories = ReturnType<typeof createRubroRepositories>;

const DEFAULT_COMPANY_TAX_ID = process.env.RUBRO_COMPANY_TAX_ID?.trim() || '101000001';
const DEFAULT_COMPANY_LEGAL_NAME =
  process.env.RUBRO_COMPANY_LEGAL_NAME?.trim() || 'Rubro Demo SRL';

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
      ensureDefault: async () => {
        const [existing] = await db
          .select()
          .from(companies)
          .where(eq(companies.taxId, DEFAULT_COMPANY_TAX_ID))
          .limit(1);
        if (existing) return existing;

        const [first] = await db.select().from(companies).limit(1);
        if (first) return first;

        const [created] = await db
          .insert(companies)
          .values({
            legalName: DEFAULT_COMPANY_LEGAL_NAME,
            tradeName: DEFAULT_COMPANY_LEGAL_NAME,
            taxId: DEFAULT_COMPANY_TAX_ID,
            taxRegime: 'ORDINARIO',
            countryCode: 'DO',
            defaultCurrency: 'DOP',
            timezone: 'America/Santo_Domingo',
          })
          .onConflictDoNothing({ target: companies.taxId })
          .returning();
        if (created) return created;

        const [refetched] = await db
          .select()
          .from(companies)
          .where(eq(companies.taxId, DEFAULT_COMPANY_TAX_ID))
          .limit(1);
        return refetched!;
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
      findByIdAny: async (id: string) => {
        const [row] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
        return row ?? null;
      },
      findByTaxId: async (companyId: string, taxId: string) => {
        const [row] = await db
          .select()
          .from(customers)
          .where(and(eq(customers.companyId, companyId), eq(customers.taxId, taxId)))
          .limit(1);
        return row ?? null;
      },
      create: async (input: typeof customers.$inferInsert) => {
        const [row] = await db.insert(customers).values(input).returning();
        return row!;
      },
      update: async (id: string, patch: Partial<typeof customers.$inferInsert>) => {
        const [row] = await db
          .update(customers)
          .set({ ...patch, updatedAt: new Date() })
          .where(eq(customers.id, id))
          .returning();
        return row ?? null;
      },
    },

    items: {
      listByCompany: (companyId: string) =>
        db.select().from(items).where(eq(items.companyId, companyId)),
      findByIdAny: async (id: string) => {
        const [row] = await db.select().from(items).where(eq(items.id, id)).limit(1);
        return row ?? null;
      },
      findBySku: async (companyId: string, sku: string) => {
        const [row] = await db
          .select()
          .from(items)
          .where(and(eq(items.companyId, companyId), eq(items.sku, sku)))
          .limit(1);
        return row ?? null;
      },
      create: async (input: typeof items.$inferInsert) => {
        const [row] = await db.insert(items).values(input).returning();
        return row!;
      },
      update: async (id: string, patch: Partial<typeof items.$inferInsert>) => {
        const [row] = await db
          .update(items)
          .set({ ...patch, updatedAt: new Date() })
          .where(eq(items.id, id))
          .returning();
        return row ?? null;
      },
    },

    fiscalSequences: {
      listAll: () => db.select().from(fiscalSequences),
      listByCompany: (companyId: string) =>
        db.select().from(fiscalSequences).where(eq(fiscalSequences.companyId, companyId)),
      findById: async (id: string) => {
        const [row] = await db
          .select()
          .from(fiscalSequences)
          .where(eq(fiscalSequences.id, id))
          .limit(1);
        return row ?? null;
      },
      create: async (input: typeof fiscalSequences.$inferInsert) => {
        const [row] = await db.insert(fiscalSequences).values(input).returning();
        return row!;
      },
      update: async (id: string, patch: Partial<typeof fiscalSequences.$inferInsert>) => {
        const [row] = await db
          .update(fiscalSequences)
          .set({ ...patch, updatedAt: new Date() })
          .where(eq(fiscalSequences.id, id))
          .returning();
        return row ?? null;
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
