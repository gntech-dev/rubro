import type { ConnectionOptions, DefaultJobOptions, Job } from 'bullmq';
import { Worker } from 'bullmq';

export const RUBRO_QUEUE_NAMES = {
  ECF_DISPATCH: 'ecf-dispatch',
  STATUTORY_REPORTS: 'statutory-reports',
  PDF_RENDERING: 'pdf-rendering',
  ALERTS: 'alerts',
} as const;

export type RubroQueueName = (typeof RUBRO_QUEUE_NAMES)[keyof typeof RUBRO_QUEUE_NAMES];

export interface EcfDispatchJobPayload {
  companyId: string;
  invoiceId: string;
  eNcf: string;
  documentTypeCode: string;
  environment: 'precert' | 'cert' | 'prod';
}

export interface StatutoryReportJobPayload {
  companyId: string;
  reportCode: '606' | '607' | '608' | '609' | 'SUIR_PLUS' | 'DGT3' | 'DGT4';
  period: string; // YYYYMM
  requestedByUserId: string;
}

export interface PdfRenderingJobPayload {
  companyId: string;
  template: 'ECF_RI' | 'PAYSLIP' | 'PURCHASE_ORDER';
  entityId: string;
}

export interface AlertJobPayload {
  companyId: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  category: 'LOW_STOCK' | 'NCF_EXPIRY' | 'CERT_EXPIRY';
  message: string;
}

export const DEFAULT_BULLMQ_JOB_OPTIONS: DefaultJobOptions = {
  attempts: 5,
  backoff: {
    type: 'exponential',
    delay: 5000,
  },
  removeOnComplete: 500,
  removeOnFail: 1000,
};

export function parseRedisConnection(redisUrl = 'redis://localhost:6379'): ConnectionOptions {
  const parsed = new URL(redisUrl);
  const dbText = parsed.pathname.replace('/', '').trim();
  const db = dbText.length > 0 ? Number(dbText) : undefined;

  return {
    host: parsed.hostname || 'localhost',
    port: parsed.port ? Number(parsed.port) : 6379,
    ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
    ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
    ...(db !== undefined && Number.isInteger(db) ? { db } : {}),
    maxRetriesPerRequest: null,
  };
}

export function createRubroWorkers(connection: ConnectionOptions): Worker[] {
  const ecfWorker = new Worker<EcfDispatchJobPayload>(
    RUBRO_QUEUE_NAMES.ECF_DISPATCH,
    async (job: Job<EcfDispatchJobPayload>) => {
      return {
        queued: true,
        invoiceId: job.data.invoiceId,
        eNcf: job.data.eNcf,
      };
    },
    { connection, concurrency: 4 },
  );

  const reportWorker = new Worker<StatutoryReportJobPayload>(
    RUBRO_QUEUE_NAMES.STATUTORY_REPORTS,
    async (job: Job<StatutoryReportJobPayload>) => {
      return {
        queued: true,
        reportCode: job.data.reportCode,
        period: job.data.period,
      };
    },
    { connection, concurrency: 2 },
  );

  const pdfWorker = new Worker<PdfRenderingJobPayload>(
    RUBRO_QUEUE_NAMES.PDF_RENDERING,
    async (job: Job<PdfRenderingJobPayload>) => {
      return {
        queued: true,
        template: job.data.template,
        entityId: job.data.entityId,
      };
    },
    { connection, concurrency: 4 },
  );

  const alertWorker = new Worker<AlertJobPayload>(
    RUBRO_QUEUE_NAMES.ALERTS,
    async (job: Job<AlertJobPayload>) => {
      return {
        acknowledged: true,
        category: job.data.category,
      };
    },
    { connection, concurrency: 2 },
  );

  return [ecfWorker, reportWorker, pdfWorker, alertWorker];
}
