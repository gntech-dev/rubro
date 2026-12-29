import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export interface ArchiveObjectInput {
  key: string;
  body: string | Buffer;
  contentType: string;
  metadata?: Record<string, string>;
}

export interface FiscalArchiveStore {
  putObject(input: ArchiveObjectInput): Promise<{ key: string }>;
}

export function buildEcfArchiveKey(params: {
  companyId: string;
  eNcf: string;
  issueDate: Date;
  suffix?: 'xml' | 'ri.pdf';
}): string {
  const year = params.issueDate.getUTCFullYear();
  const month = String(params.issueDate.getUTCMonth() + 1).padStart(2, '0');
  const ext = params.suffix === 'ri.pdf' ? '-ri.pdf' : '.xml';
  return `companies/${params.companyId}/ecf/${year}/${month}/${params.eNcf}${ext}`;
}

export interface S3FiscalArchiveOptions {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}

/**
 * Almacena XML e-CF firmados y PDFs de Representación Impresa en S3 / MinIO / R2
 * para cumplir la conservación legal obligatoria de 10 años (Art. 13 Ley 32-23).
 */
export class S3FiscalArchiveStore implements FiscalArchiveStore {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(options: S3FiscalArchiveOptions) {
    this.bucket = options.bucket;
    this.client = new S3Client({
      region: options.region,
      ...(options.endpoint ? { endpoint: options.endpoint } : {}),
      forcePathStyle: options.forcePathStyle ?? true,
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
    });
  }

  async putObject(input: ArchiveObjectInput): Promise<{ key: string }> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: input.key,
        Body: input.body,
        ContentType: input.contentType,
        ...(input.metadata ? { Metadata: input.metadata } : {}),
      }),
    );

    return { key: input.key };
  }
}

/**
 * Implementación en memoria utilizada en pruebas unitarias y desarrollo sin MinIO.
 */
export class InMemoryFiscalArchiveStore implements FiscalArchiveStore {
  public readonly objects = new Map<string, ArchiveObjectInput>();

  async putObject(input: ArchiveObjectInput): Promise<{ key: string }> {
    this.objects.set(input.key, input);
    return { key: input.key };
  }
}
