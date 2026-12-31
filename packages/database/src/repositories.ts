import { payrollRepository } from './payroll.js';
import { stockMovements } from './stock-movements.js';
import { ecfRepository } from './ecf.js';
import { allocateNextFiscalSequence } from './fiscal-sequence.js';
import { heldCartRepository } from './held-carts.js';
import { posRepository } from './pos.js';
import { supplierBillRepository } from './supplier-bills.js';
import { purchaseOrderRepository } from './purchase-orders.js';
import { and, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  accounts,
  auditLogs,
  branches,
  chartOfAccounts,
  companies,
  customers,
  dgiiTaxpayers,
  digitalCertificates,
  employees, employeeLaborEvents,
  fiscalSequences,
  inventoryLedger,
  invoiceLines,
  invoices,
  items,
  journalEntries,
  journalEntryLines,
  memberships,
  paymentAllocations,
  payments,
  quoteLines,
  quotes,
  sessions,
  stockBalances,
  suppliers,
  treasuryAccounts,
  users,
  warehouses,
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
    stockMovements: stockMovements(db),
    payroll: payrollRepository(db),
    access: {
      async owns(companyId: string, resources: Map<string, Set<string>>, branchId?: string) {
        const tables = { items, suppliers, customers, employees, quotes, invoices, fiscalSequences,
          treasuryAccounts, digitalCertificates, warehouses, branches };
        for (const [key, ids] of resources) {
          const table = tables[key as keyof typeof tables];
          if (!table || !ids.size ||
              [...ids].some(id => !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) return false;
          const rows = await db.select({ id: table.id }).from(table)
            .where(and(eq(table.companyId, companyId), inArray(table.id, [...ids]),
              branchId && key === 'warehouses' ? eq(warehouses.branchId, branchId) : undefined));
          if (rows.length !== ids.size) return false;
        }
        return true;
      },
    },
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
      update: async (
        id: string,
        input: Partial<
          Pick<
            typeof companies.$inferInsert,
            'legalName'
              | 'tradeName'
              | 'taxId'
              | 'address'
              | 'phone'
              | 'email'
              | 'logoUrl'
              | 'taxRegime'
              | 'defaultCurrency'
              | 'timezone'
              | 'electronicInvoicingEnabled'
          >
        >,
      ) => {
        const [row] = await db
          .update(companies)
          .set({ ...input, updatedAt: new Date() })
          .where(eq(companies.id, id))
          .returning();
        return row ?? null;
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
      allocate: (input: Parameters<typeof allocateNextFiscalSequence>[1]) => allocateNextFiscalSequence(db, input),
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

    digitalCertificates: {
      listByCompany: (companyId: string) =>
        db.select().from(digitalCertificates).where(eq(digitalCertificates.companyId, companyId)),
      create: async (input: typeof digitalCertificates.$inferInsert) => {
        const [row] = await db.insert(digitalCertificates).values(input).returning();
        return row!;
      },
    },

    quotes: {
      listByCompany: async (companyId: string) => {
        const headers = await db
          .select()
          .from(quotes)
          .where(eq(quotes.companyId, companyId))
          .orderBy(desc(quotes.createdAt));
        const results = [];
        for (const header of headers) {
          const lines = await db
            .select()
            .from(quoteLines)
            .where(eq(quoteLines.quoteId, header.id));
          results.push({ ...header, lines });
        }
        return results;
      },
      findById: async (id: string) => {
        const [header] = await db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
        if (!header) return null;
        const lines = await db.select().from(quoteLines).where(eq(quoteLines.quoteId, header.id));
        return { ...header, lines };
      },
      createWithLines: async (
        header: typeof quotes.$inferInsert,
        lines: Array<Omit<typeof quoteLines.$inferInsert, 'quoteId'>>,
      ) =>
        db.transaction(async (tx) => {
          const [created] = await tx.insert(quotes).values(header).returning();
          const createdLines =
            lines.length > 0
              ? await tx
                  .insert(quoteLines)
                  .values(lines.map((line) => ({ ...line, quoteId: created!.id })))
                  .returning()
              : [];
          return { ...created!, lines: createdLines };
        }),
      markConverted: async (id: string, invoiceId: string) => {
        const [row] = await db
          .update(quotes)
          .set({ status: 'CONVERTED', convertedInvoiceId: invoiceId, updatedAt: new Date() })
          .where(eq(quotes.id, id))
          .returning();
        return row ?? null;
      },
    },

    invoices: {
      listByCompany: async (companyId: string) => {
        const headers = await db
          .select()
          .from(invoices)
          .where(eq(invoices.companyId, companyId))
          .orderBy(desc(invoices.issueDate));
        const results = [];
        for (const header of headers) {
          const lines = await db
            .select()
            .from(invoiceLines)
            .where(eq(invoiceLines.invoiceId, header.id));
          results.push({ ...header, lines });
        }
        return results;
      },
      findById: async (id: string) => {
        const [header] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
        if (!header) return null;
        const lines = await db
          .select()
          .from(invoiceLines)
          .where(eq(invoiceLines.invoiceId, header.id));
        return { ...header, lines };
      },
      createWithLines: async (
        header: typeof invoices.$inferInsert,
        lines: Array<Omit<typeof invoiceLines.$inferInsert, 'invoiceId'>>,
      ) =>
        db.transaction(async (tx) => {
          const [created] = await tx.insert(invoices).values(header).returning();
          const createdLines =
            lines.length > 0
              ? await tx
                  .insert(invoiceLines)
                  .values(lines.map((line) => ({ ...line, invoiceId: created!.id })))
                  .returning()
              : [];
          return { ...created!, lines: createdLines };
        }),
    },

    suppliers: {
      listByCompany: (companyId: string) =>
        db.select().from(suppliers).where(eq(suppliers.companyId, companyId)),
      findById: async (id: string) => {
        const [row] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
        return row ?? null;
      },
      findByTaxId: async (companyId: string, taxId: string) => {
        const [row] = await db
          .select()
          .from(suppliers)
          .where(and(eq(suppliers.companyId, companyId), eq(suppliers.taxId, taxId)))
          .limit(1);
        return row ?? null;
      },
      create: async (input: typeof suppliers.$inferInsert) => {
        const [row] = await db.insert(suppliers).values(input).returning();
        return row!;
      },
      update: async (id: string, patch: Partial<typeof suppliers.$inferInsert>) => {
        const [row] = await db
          .update(suppliers)
          .set({ ...patch, updatedAt: new Date() })
          .where(eq(suppliers.id, id))
          .returning();
        return row ?? null;
      },
    },

    employees: {
      listByCompany: (companyId: string) =>
        db.select().from(employees).where(eq(employees.companyId, companyId)),
      findById: async (id: string) => {
        const [row] = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
        return row ?? null;
      },
      findByCedula: async (companyId: string, cedula: string) => {
        const [row] = await db
          .select()
          .from(employees)
          .where(and(eq(employees.companyId, companyId), eq(employees.cedula, cedula)))
          .limit(1);
        return row ?? null;
      },
      create: (input: typeof employees.$inferInsert) => db.transaction(async tx => {
        const [row] = await tx.insert(employees).values(input).returning();
        await tx.insert(employeeLaborEvents).values({
          companyId: row!.companyId, employeeId: row!.id, eventType: 'HIRE',
          effectiveDate: row!.hireDate, newSalaryDop: row!.monthlySalaryDop,
          notes: 'Ingreso registrado para DGT-4',
        });
        return row!;
      }),
      change: (companyId: string, id: string, edit: (row: typeof employees.$inferSelect) => {
        patch: Partial<typeof employees.$inferInsert>;
        events: (typeof employeeLaborEvents.$inferInsert)[];
      }) => db.transaction(async tx => {
        const where = and(eq(employees.companyId, companyId), eq(employees.id, id));
        const [current] = await tx.select().from(employees).where(where).for('update');
        if (!current) return null;
        const { patch, events } = edit(current);
        const [updated] = await tx.update(employees).set({ ...patch, updatedAt: new Date() }).where(where).returning();
        if (events.length) await tx.insert(employeeLaborEvents).values(events);
        return updated!;
      }),
      history: (companyId: string, period: string) => db.select({
        event: employeeLaborEvents, cedula: employees.cedula,
        firstName: employees.firstName, lastName: employees.lastName,
      }).from(employeeLaborEvents).innerJoin(employees, eq(employeeLaborEvents.employeeId, employees.id))
        .where(and(eq(employeeLaborEvents.companyId, companyId), eq(employees.companyId, companyId),
          sql`to_char(${employeeLaborEvents.effectiveDate}, 'YYYYMM') = ${period}`))
        .orderBy(employeeLaborEvents.effectiveDate, employeeLaborEvents.createdAt, employeeLaborEvents.id),
      update: async (id: string, patch: Partial<typeof employees.$inferInsert>) => {
        const [row] = await db
          .update(employees)
          .set({ ...patch, updatedAt: new Date() })
          .where(eq(employees.id, id))
          .returning();
        return row ?? null;
      },
    },

    chartOfAccounts: {
      listByCompany: (companyId: string) =>
        db.select().from(chartOfAccounts).where(eq(chartOfAccounts.companyId, companyId)),
      findByCode: async (companyId: string, code: string) => {
        const [row] = await db
          .select()
          .from(chartOfAccounts)
          .where(and(eq(chartOfAccounts.companyId, companyId), eq(chartOfAccounts.code, code)))
          .limit(1);
        return row ?? null;
      },
      create: async (input: typeof chartOfAccounts.$inferInsert) => {
        const [row] = await db.insert(chartOfAccounts).values(input).returning();
        return row!;
      },
    },

    journalEntries: {
      listByCompany: async (companyId: string) => {
        const headers = await db
          .select()
          .from(journalEntries)
          .where(eq(journalEntries.companyId, companyId))
          .orderBy(desc(journalEntries.entryDate), desc(journalEntries.createdAt));
        const results = [];
        for (const header of headers) {
          const lines = await db
            .select()
            .from(journalEntryLines)
            .where(eq(journalEntryLines.journalEntryId, header.id));
          results.push({ ...header, lines });
        }
        return results;
      },
      createWithLines: async (
        header: typeof journalEntries.$inferInsert,
        lines: Array<Omit<typeof journalEntryLines.$inferInsert, 'journalEntryId'>>,
      ) =>
        db.transaction(async (tx) => {
          const [created] = await tx.insert(journalEntries).values(header).returning();
          const createdLines =
            lines.length > 0
              ? await tx
                  .insert(journalEntryLines)
                  .values(lines.map((line) => ({ ...line, journalEntryId: created!.id })))
                  .returning()
              : [];
          return { ...created!, lines: createdLines };
        }),
    },

    auth: {
      findUserByEmail: async (email: string) => {
        const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
        return row ?? null;
      },
      findUserById: async (id: string) => {
        const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
        return row ?? null;
      },
      findCredentialAccount: async (userId: string) => {
        const [row] = await db
          .select()
          .from(accounts)
          .where(and(eq(accounts.userId, userId), eq(accounts.providerId, 'credential')))
          .limit(1);
        return row ?? null;
      },
      createUserWithSession: async (input: {
        companyId: string;
        branchId?: string;
        invitedRole?: typeof memberships.$inferInsert['role'];
        user: typeof users.$inferInsert;
        account: typeof accounts.$inferInsert;
        session?: typeof sessions.$inferInsert;
      }) =>
        db.transaction(async (tx) => {
          const [company] = await tx.select().from(companies)
            .where(eq(companies.id, input.companyId)).for('update');
          if (!company?.isActive) return null;
          const [existing] = await tx.select({ id: memberships.id }).from(memberships)
            .where(eq(memberships.companyId, input.companyId)).limit(1);
          if (existing && !input.invitedRole) return null;
          const role = existing ? input.invitedRole! : 'OWNER';
          await tx.insert(users).values(input.user);
          await tx.insert(accounts).values(input.account);
          if (input.session) await tx.insert(sessions).values(input.session);
          await tx.insert(memberships).values({ companyId: input.companyId, userId: input.user.id, role, branchId: input.branchId });
          return role;
        }),
      createSession: async (input: typeof sessions.$inferInsert) => {
        const [row] = await db.insert(sessions).values(input).returning();
        return row!;
      },
      findSessionByToken: async (token: string) => {
        const [row] = await db.select().from(sessions).where(eq(sessions.token, token)).limit(1);
        return row ?? null;
      },
      deleteSessionByToken: async (token: string) => {
        await db.delete(sessions).where(eq(sessions.token, token));
      },
    },

    memberships: {
      activeForUser: async (userId: string) => {
        const rows = await db.select({ membership: memberships, branch: branches })
          .from(memberships).innerJoin(companies, eq(companies.id, memberships.companyId))
          .leftJoin(branches, eq(branches.id, memberships.branchId))
          .where(and(eq(memberships.userId, userId), eq(memberships.isActive, true),
            eq(companies.isActive, true))).limit(2);
        if (rows.length !== 1) return null;
        const { membership, branch } = rows[0]!;
        if (membership.branchId && (!branch?.isActive || branch.companyId !== membership.companyId)) return null;
        return membership;
      },
      listByCompany: (companyId: string) =>
        db.select().from(memberships).where(eq(memberships.companyId, companyId)),
      listByCompanyWithUsers: (companyId: string) =>
        db
          .select({
            id: memberships.id,
            companyId: memberships.companyId,
            userId: memberships.userId,
            role: memberships.role,
            isActive: memberships.isActive,
            createdAt: memberships.createdAt,
            userName: users.name,
            userEmail: users.email,
            branchId: memberships.branchId,
          })
          .from(memberships)
          .innerJoin(users, eq(memberships.userId, users.id))
          .where(eq(memberships.companyId, companyId)),
      findByCompanyAndUser: async (companyId: string, userId: string) => {
        const [row] = await db
          .select()
          .from(memberships)
          .where(and(eq(memberships.companyId, companyId), eq(memberships.userId, userId)))
          .limit(1);
        return row ?? null;
      },
      create: async (input: typeof memberships.$inferInsert) => {
        const [row] = await db.insert(memberships).values(input).returning();
        return row!;
      },
      updateRole: async (
        id: string,
        companyId: string,
        patch: Partial<Pick<typeof memberships.$inferInsert, 'role' | 'isActive'>>,
      ) => {
        const [row] = await db
          .update(memberships)
          .set(patch)
          .where(and(eq(memberships.id, id), eq(memberships.companyId, companyId)))
          .returning();
        return row ?? null;
      },
    },

    branches: {
      listByCompany: (companyId: string) =>
        db.select().from(branches).where(eq(branches.companyId, companyId)),
      create: async (input: typeof branches.$inferInsert) => {
        const [row] = await db.insert(branches).values(input).returning();
        return row!;
      },
      ensureDefault: async (companyId: string) => {
        const [existing] = await db
          .select()
          .from(branches)
          .where(eq(branches.companyId, companyId))
          .limit(1);
        if (existing) return existing;
        const [created] = await db
          .insert(branches)
          .values({
            companyId,
            code: 'MAIN',
            name: 'Sucursal Principal',
            isMain: true,
            isActive: true,
          })
          .onConflictDoNothing({ target: [branches.companyId, branches.code] })
          .returning();
        if (created) return created;
        const [refetched] = await db
          .select()
          .from(branches)
          .where(and(eq(branches.companyId, companyId), eq(branches.code, 'MAIN')))
          .limit(1);
        return refetched!;
      },
    },

    warehouses: {
      listByCompany: (companyId: string) =>
        db.select().from(warehouses).where(eq(warehouses.companyId, companyId)),
      findById: async (id: string) => {
        const [row] = await db.select().from(warehouses).where(eq(warehouses.id, id)).limit(1);
        return row ?? null;
      },
      findByCode: async (companyId: string, code: string) => {
        const [row] = await db
          .select()
          .from(warehouses)
          .where(and(eq(warehouses.companyId, companyId), eq(warehouses.code, code)))
          .limit(1);
        return row ?? null;
      },
      create: async (input: typeof warehouses.$inferInsert) => {
        const [row] = await db.insert(warehouses).values(input).returning();
        return row!;
      },
    },

    treasuryAccounts: {
      listByCompany: (companyId: string) =>
        db.select().from(treasuryAccounts).where(eq(treasuryAccounts.companyId, companyId)),
      findById: async (id: string) => {
        const [row] = await db
          .select()
          .from(treasuryAccounts)
          .where(eq(treasuryAccounts.id, id))
          .limit(1);
        return row ?? null;
      },
      findByCode: async (companyId: string, code: string) => {
        const [row] = await db
          .select()
          .from(treasuryAccounts)
          .where(and(eq(treasuryAccounts.companyId, companyId), eq(treasuryAccounts.code, code)))
          .limit(1);
        return row ?? null;
      },
      create: async (input: typeof treasuryAccounts.$inferInsert) => {
        const [row] = await db.insert(treasuryAccounts).values(input).returning();
        return row!;
      },
      updateBalance: async (id: string, currentBalance: string) => {
        const [row] = await db
          .update(treasuryAccounts)
          .set({ currentBalance, updatedAt: new Date() })
          .where(eq(treasuryAccounts.id, id))
          .returning();
        return row ?? null;
      },
    },

    stockBalances: {
      find: async (warehouseId: string, itemId: string) => {
        const [row] = await db
          .select()
          .from(stockBalances)
          .where(
            and(
              eq(stockBalances.warehouseId, warehouseId),
              eq(stockBalances.itemId, itemId),
            ),
          )
          .limit(1);
        return row ?? null;
      },
      list: async (filters: { companyId?: string; branchId?: string; warehouseId?: string; itemId?: string } = {}) => {
        const conditions = [];
        if (filters.companyId) conditions.push(eq(stockBalances.companyId, filters.companyId));
        if (filters.branchId) conditions.push(inArray(stockBalances.warehouseId,
          db.select({ id: warehouses.id }).from(warehouses).where(eq(warehouses.branchId, filters.branchId))));
        if (filters.warehouseId) conditions.push(eq(stockBalances.warehouseId, filters.warehouseId));
        if (filters.itemId) conditions.push(eq(stockBalances.itemId, filters.itemId));
        return conditions.length > 0
          ? db
              .select()
              .from(stockBalances)
              .where(and(...conditions))
          : db.select().from(stockBalances);
      },
      upsert: async (input: typeof stockBalances.$inferInsert) => {
        const [existing] = await db
          .select()
          .from(stockBalances)
          .where(
            and(
              eq(stockBalances.warehouseId, input.warehouseId),
              eq(stockBalances.itemId, input.itemId),
            ),
          )
          .limit(1);
        if (existing) {
          const [updated] = await db
            .update(stockBalances)
            .set({
              quantityOnHand: input.quantityOnHand ?? existing.quantityOnHand,
              averageUnitCost: input.averageUnitCost ?? existing.averageUnitCost,
              minStockLevel: input.minStockLevel ?? existing.minStockLevel,
              updatedAt: new Date(),
            })
            .where(eq(stockBalances.id, existing.id))
            .returning();
          return updated!;
        }
        const [created] = await db.insert(stockBalances).values(input).returning();
        return created!;
      },
    },

    inventoryLedger: {
      append: async (input: typeof inventoryLedger.$inferInsert) => {
        const [row] = await db.insert(inventoryLedger).values(input).returning();
        return row!;
      },
      list: async (filters: { companyId?: string; branchId?: string; warehouseId?: string; itemId?: string; limit?: number } = {}) => {
        const conditions = [];
        if (filters.companyId) conditions.push(eq(inventoryLedger.companyId, filters.companyId));
        if (filters.branchId) conditions.push(inArray(inventoryLedger.warehouseId,
          db.select({ id: warehouses.id }).from(warehouses).where(eq(warehouses.branchId, filters.branchId))));
        if (filters.warehouseId) {
          conditions.push(eq(inventoryLedger.warehouseId, filters.warehouseId));
        }
        if (filters.itemId) {
          conditions.push(eq(inventoryLedger.itemId, filters.itemId));
        }
        const query =
          conditions.length > 0
            ? db
                .select()
                .from(inventoryLedger)
                .where(and(...conditions))
            : db.select().from(inventoryLedger);
        return query.orderBy(desc(inventoryLedger.createdAt)).limit(filters.limit ?? 200);
      },
    },

    payments: {
      listByCompany: async (companyId: string) => {
        const rows = await db
          .select()
          .from(payments)
          .where(eq(payments.companyId, companyId))
          .orderBy(desc(payments.createdAt));
        const results = [];
        for (const row of rows) {
          const allocs = await db
            .select()
            .from(paymentAllocations)
            .where(eq(paymentAllocations.paymentId, row.id));
          results.push({ ...row, allocations: allocs });
        }
        return results;
      },
      createWithAllocations: async (
        paymentInput: Omit<typeof payments.$inferInsert, 'paymentNumber'>,
        allocationsInput: Array<Omit<typeof paymentAllocations.$inferInsert, 'paymentId'>>,
      ) =>
        db.transaction(async (tx) => {
          // Serialize allocation per company across API processes and restarts.
          const companyId = paymentInput.companyId;
          await tx.select({ id: companies.id }).from(companies)
            .where(eq(companies.id, companyId)).for('update');
          const [next] = await tx.select({
            number: sql<string>`coalesce(max(substring(${payments.paymentNumber} from '^PAG-([0-9]+)$')::numeric), 0) + 1`,
          }).from(payments).where(eq(payments.companyId, companyId));
          const paymentNumber = 'PAG-' + String(next!.number).padStart(6, '0');
          const [created] = await tx.insert(payments).values({ ...paymentInput, paymentNumber }).returning();
          const createdAllocs = [];
          for (const alloc of allocationsInput) {
            const [row] = await tx
              .insert(paymentAllocations)
              .values({
                ...alloc,
                paymentId: created!.id,
              })
              .returning();
            createdAllocs.push(row!);
          }
          const delta = paymentInput.direction === 'INCOMING'
            ? paymentInput.amount : '-' + paymentInput.amount;
          const [account] = await tx.update(treasuryAccounts)
            .set({ currentBalance: sql`${treasuryAccounts.currentBalance} + ${delta}::numeric`, updatedAt: new Date() })
            .where(and(eq(treasuryAccounts.id, paymentInput.treasuryAccountId),
              eq(treasuryAccounts.companyId, companyId)))
            .returning({ currentBalance: treasuryAccounts.currentBalance });
          if (!account) throw new Error('Treasury account unavailable');
          return { ...created!, allocations: createdAllocs, currentBalance: account.currentBalance };
        }),
    },

    dgiiTaxpayers: {
      findByTaxId: async (taxId: string) => {
        const clean = taxId.replace(/\D+/g, '');
        const [row] = await db
          .select()
          .from(dgiiTaxpayers)
          .where(eq(dgiiTaxpayers.taxId, clean))
          .limit(1);
        return row ?? null;
      },
      searchByName: async (query: string, limit = 20) => {
        const trimmed = query.trim();
        if (!trimmed) return [];
        return db
          .select()
          .from(dgiiTaxpayers)
          .where(ilike(dgiiTaxpayers.legalName, `%${trimmed}%`))
          .limit(limit);
      },
      count: async () => {
        const [row] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(dgiiTaxpayers);
        return row?.count ?? 0;
      },
      upsertBatch: async (records: Array<typeof dgiiTaxpayers.$inferInsert>, batchSize = 500) => {
        let upserted = 0;
        const now = new Date();
        for (let i = 0; i < records.length; i += batchSize) {
          const chunk = records.slice(i, i + batchSize).map((r) => ({ ...r, syncedAt: now }));
          await db
            .insert(dgiiTaxpayers)
            .values(chunk)
            .onConflictDoUpdate({
              target: dgiiTaxpayers.taxId,
              set: {
                legalName: sql`excluded.legal_name`,
                commercialName: sql`excluded.commercial_name`,
                economicActivity: sql`excluded.economic_activity`,
                registrationDate: sql`excluded.registration_date`,
                status: sql`excluded.status`,
                paymentRegime: sql`excluded.payment_regime`,
                syncedAt: now,
              },
            });
          upserted += chunk.length;
        }
        return upserted;
      },
    },

    ecf: ecfRepository(db),
    heldCarts: heldCartRepository(db),
    pos: posRepository(db),
    purchaseOrders: purchaseOrderRepository(db),
    supplierBills: supplierBillRepository(db),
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
