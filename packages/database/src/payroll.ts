import { and, eq, inArray, sql } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import { companies, employees, payrollNovelties, payrollRunLines, payrollRuns } from './schema/index.js';

type Run = Omit<typeof payrollRuns.$inferSelect, 'createdAt'> & { createdAt: string };
type Details = NonNullable<typeof payrollRunLines.$inferSelect.employeeSnapshot>;
type Line = Omit<typeof payrollRunLines.$inferSelect, 'id' | 'payrollRunId' | 'employeeSnapshot'> & Details;
type Result = Run & { lines: Line[] };
type Novelty = typeof payrollNovelties.$inferSelect;
export class PayrollConflict extends Error {}

export function payrollRepository(db: RubroDatabase) {
  return {
    add: (input: typeof payrollNovelties.$inferInsert) => db.transaction(async tx => {
      const [employee] = await tx.select().from(employees).where(and(
        eq(employees.companyId, input.companyId), eq(employees.id, input.employeeId),
      )).for('share');
      if (!employee) return null;
      const [row] = await tx.insert(payrollNovelties).values(input).returning();
      return row!;
    }),
    approve: (companyId: string, period: string, calculate: (
      staff: (typeof employees.$inferSelect)[], pending: Novelty[], number: string,
    ) => Result) => db.transaction(async tx => {
      const [company] = await tx.select().from(companies).where(eq(companies.id, companyId)).for('update');
      if (!company?.isActive) throw new PayrollConflict('Empresa no disponible.');
      const staff = await tx.select().from(employees).where(eq(employees.companyId, companyId))
        .orderBy(employees.id).for('update');
      const pending = await tx.select().from(payrollNovelties).where(and(
        eq(payrollNovelties.companyId, companyId), eq(payrollNovelties.periodLabel, period),
        eq(payrollNovelties.appliedInRun, false),
      )).for('update');
      const [next] = await tx.select({
        n: sql<string>`coalesce(max(substring(${payrollRuns.runNumber} from '^NOM-([0-9]+)$')::numeric),0)+1`,
      }).from(payrollRuns).where(eq(payrollRuns.companyId, companyId));
      const result = calculate(staff, pending, 'NOM-' + String(next!.n).padStart(6, '0'));
      const { lines, createdAt, ...header } = result;
      const ids = lines.map(line => line.employeeId);
      const [prior] = await tx.select({ id: payrollRuns.id }).from(payrollRuns)
        .innerJoin(payrollRunLines, eq(payrollRunLines.payrollRunId, payrollRuns.id)).where(and(
          eq(payrollRuns.companyId, companyId), eq(payrollRuns.periodStart, header.periodStart),
          eq(payrollRuns.periodEnd, header.periodEnd), inArray(payrollRuns.status, ['APPROVED', 'PAID']),
          inArray(payrollRunLines.employeeId, ids),
        )).limit(1);
      if (prior) throw new PayrollConflict('Ya existe una nómina aprobada para este empleado y período.');
      await tx.insert(payrollRuns).values({ ...header, createdAt: new Date(createdAt) });
      await tx.insert(payrollRunLines).values(lines.map(line => {
        const { employeeName, cedula, nss, position, bankName, bankAccountNumber, bankAccountType, ...values } = line;
        return { ...values, payrollRunId: header.id, employeeSnapshot: {
          employeeName, cedula, nss, position, bankName, bankAccountNumber, bankAccountType,
        } };
      }));
      const applied = pending.filter(n => ids.includes(n.employeeId)).map(n => n.id);
      if (applied.length) await tx.update(payrollNovelties).set({ appliedInRun: true })
        .where(and(eq(payrollNovelties.companyId, companyId), inArray(payrollNovelties.id, applied)));
      return result;
    }),
    list: async (companyId: string, id?: string): Promise<Result[]> => {
      const runs = await db.select().from(payrollRuns).where(and(eq(payrollRuns.companyId, companyId),
        id ? eq(payrollRuns.id, id) : undefined)).orderBy(payrollRuns.createdAt);
      if (!runs.length) return [];
      const details = await db.select().from(payrollRunLines)
        .where(inArray(payrollRunLines.payrollRunId, runs.map(r => r.id))).orderBy(payrollRunLines.employeeId);
      return runs.map(row => ({
        ...row, createdAt: row.createdAt.toISOString(),
        lines: details.filter(l => l.payrollRunId === row.id).map(({ employeeSnapshot, id, payrollRunId, ...line }) => {
          if (!employeeSnapshot) throw new PayrollConflict('Esta nómina histórica requiere revisión del expediente.');
          return { ...line, ...employeeSnapshot };
        }),
      }));
    },
  };
}
