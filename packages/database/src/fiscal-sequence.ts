import { and, asc, eq } from 'drizzle-orm';
import type { RubroDatabase } from './client.js';
import { fiscalSequences } from './schema/fiscal.js';

export type AllocatableDocumentType =
  | 'E31'
  | 'E32'
  | 'E33'
  | 'E34'
  | 'E41'
  | 'E43'
  | 'E44'
  | 'E45'
  | 'E46'
  | 'E47'
  | 'B01'
  | 'B02'
  | 'B03'
  | 'B04'
  | 'B11'
  | 'B13'
  | 'B14'
  | 'B15'
  | 'B16'
  | 'B17';

export function formatFiscalSequenceNumber(
  documentType: AllocatableDocumentType,
  sequenceNumber: number,
): string {
  if (!Number.isInteger(sequenceNumber) || sequenceNumber <= 0) {
    throw new Error('El número secuencial fiscal debe ser un entero positivo.');
  }
  const isElectronic = documentType.startsWith('E');
  const padLength = isElectronic ? 10 : 8;
  return `${documentType}${String(sequenceNumber).padStart(padLength, '0')}`;
}

export interface AllocatedFiscalSequence {
  sequenceId: string;
  documentType: AllocatableDocumentType;
  sequenceNumber: number;
  formattedNumber: string;
  expiresAt: string;
}

/**
 * Asigna el próximo NCF / e-NCF dentro de una transacción ACID utilizando
 * SELECT ... FOR UPDATE para evitar colisiones y saltos bajo concurrencia.
 */
export class SequenceUnavailable extends Error {}

export async function allocateNextFiscalSequence(
  db: Pick<RubroDatabase, 'transaction'>,
  params: {
    companyId: string;
    documentType: AllocatableDocumentType;
    now?: Date;
    id?: string;
  },
): Promise<AllocatedFiscalSequence> {
  const todayIso = (params.now ?? new Date()).toISOString().slice(0, 10);

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(fiscalSequences)
      .where(
        and(
          eq(fiscalSequences.companyId, params.companyId),
          eq(fiscalSequences.documentType, params.documentType),
          eq(fiscalSequences.isActive, true),
          params.id ? eq(fiscalSequences.id, params.id) : undefined,
        ),
      )
      .orderBy(asc(fiscalSequences.expiresAt), asc(fiscalSequences.startNumber))
      .for('update');

    const sequence = rows.find((row) => row.expiresAt >= todayIso && row.currentNumber < row.endNumber);
    if (!sequence) {
      throw new SequenceUnavailable(
        `No existe secuencia fiscal activa, vigente y con saldo para ${params.documentType} en la empresa.`,
      );
    }

    const nextNumber =
      sequence.currentNumber === 0 ? sequence.startNumber : sequence.currentNumber + 1;

    if (nextNumber > sequence.endNumber) {
      throw new SequenceUnavailable(`La secuencia fiscal para ${params.documentType} está agotada.`);
    }

    await tx
      .update(fiscalSequences)
      .set({
        currentNumber: nextNumber,
        updatedAt: new Date(),
      })
      .where(eq(fiscalSequences.id, sequence.id));

    return {
      sequenceId: sequence.id,
      documentType: params.documentType,
      sequenceNumber: nextNumber,
      formattedNumber: formatFiscalSequenceNumber(params.documentType, nextNumber),
      expiresAt: sequence.expiresAt,
    };
  });
}
