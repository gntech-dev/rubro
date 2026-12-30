import { and, asc, desc, eq } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import {
  auditLogs,
  companies,
  customers,
  digitalCertificates,
  ecfSubmissions,
  invoiceLines,
  invoices,
} from './schema/index.js';

export type EcfInvoiceStatus =
  | 'ISSUED_PENDING_DGII'
  | 'ACCEPTED'
  | 'ACCEPTED_CONDITIONAL'
  | 'REJECTED';

export type EcfSubmissionStatus =
  | 'QUEUED'
  | 'SUBMITTED'
  | 'ACCEPTED'
  | 'ACCEPTED_CONDITIONAL'
  | 'REJECTED'
  | 'FAILED';

export function ecfRepository(db: RubroDatabase) {
  return {
    async getInvoiceForTransmission(companyId: string, invoiceId: string) {
      const [invoice] = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.companyId, companyId), eq(invoices.id, invoiceId)))
        .limit(1);
      if (!invoice) return null;

      const [company] = await db
        .select()
        .from(companies)
        .where(eq(companies.id, companyId))
        .limit(1);

      const lines = await db
        .select()
        .from(invoiceLines)
        .where(eq(invoiceLines.invoiceId, invoiceId))
        .orderBy(asc(invoiceLines.lineNumber));

      const customer = invoice.customerId
        ? (
            await db
              .select()
              .from(customers)
              .where(and(eq(customers.companyId, companyId), eq(customers.id, invoice.customerId)))
              .limit(1)
          )[0] ?? null
        : null;

      const [submission] = await db
        .select()
        .from(ecfSubmissions)
        .where(and(eq(ecfSubmissions.companyId, companyId), eq(ecfSubmissions.eNcf, invoice.eNcf)))
        .limit(1);

      const [activeCert] = await db
        .select()
        .from(digitalCertificates)
        .where(and(eq(digitalCertificates.companyId, companyId), eq(digitalCertificates.isActive, true)))
        .orderBy(desc(digitalCertificates.createdAt))
        .limit(1);

      return {
        invoice,
        company: company ?? null,
        lines,
        customer,
        submission: submission ?? null,
        activeCertificate: activeCert ?? null,
      };
    },

    async recordTransmission(input: {
      companyId: string;
      invoiceId: string;
      eNcf: string;
      environment: 'precert' | 'cert' | 'prod';
      submissionStatus: EcfSubmissionStatus;
      invoiceStatus: EcfInvoiceStatus;
      trackId: string | null;
      securityCode: string | null;
      qrUrl?: string | null;
      dgiiResponse: Record<string, unknown>;
      actorUserId?: string;
    }) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(ecfSubmissions)
          .where(and(eq(ecfSubmissions.companyId, input.companyId), eq(ecfSubmissions.eNcf, input.eNcf)))
          .for('update');

        const now = new Date();
        let submission;
        if (existing) {
          const [updated] = await tx
            .update(ecfSubmissions)
            .set({
              environment: input.environment,
              status: input.submissionStatus,
              trackId: input.trackId ?? existing.trackId,
              securityCode: input.securityCode ?? existing.securityCode,
              dgiiResponse: input.dgiiResponse,
              updatedAt: now,
            })
            .where(eq(ecfSubmissions.id, existing.id))
            .returning();
          submission = updated!;
        } else {
          const [inserted] = await tx
            .insert(ecfSubmissions)
            .values({
              companyId: input.companyId,
              invoiceId: input.invoiceId,
              eNcf: input.eNcf,
              environment: input.environment,
              status: input.submissionStatus,
              trackId: input.trackId,
              securityCode: input.securityCode,
              dgiiResponse: input.dgiiResponse,
              createdAt: now,
              updatedAt: now,
            })
            .returning();
          submission = inserted!;
        }

        const [updatedInvoice] = await tx
          .update(invoices)
          .set({
            status: input.invoiceStatus,
            ...(input.securityCode ? { securityCode: input.securityCode } : {}),
            ...(input.qrUrl ? { qrUrl: input.qrUrl } : {}),
            updatedAt: now,
          })
          .where(and(eq(invoices.companyId, input.companyId), eq(invoices.id, input.invoiceId)))
          .returning();

        await tx.insert(auditLogs).values({
          companyId: input.companyId,
          actorUserId: input.actorUserId ?? null,
          module: 'fiscal',
          entityType: 'ecf_submission',
          entityId: submission.id,
          action: existing ? 'UPDATE' : 'CREATE',
          metadata: {
            invoiceId: input.invoiceId,
            eNcf: input.eNcf,
            environment: input.environment,
            submissionStatus: input.submissionStatus,
            invoiceStatus: input.invoiceStatus,
            trackId: submission.trackId,
            securityCode: submission.securityCode,
          },
        });

        return { submission, invoice: updatedInvoice! };
      });
    },

    listSubmissions(companyId: string, invoiceId?: string) {
      return db
        .select()
        .from(ecfSubmissions)
        .where(
          invoiceId
            ? and(eq(ecfSubmissions.companyId, companyId), eq(ecfSubmissions.invoiceId, invoiceId))
            : eq(ecfSubmissions.companyId, companyId),
        )
        .orderBy(desc(ecfSubmissions.updatedAt));
    },
  };
}
