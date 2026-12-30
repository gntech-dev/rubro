export interface DgiiTaxpayerRecord {
  taxId: string;
  legalName: string;
  commercialName?: string;
  economicActivity?: string;
  registrationDate?: string;
  status: string;
  paymentRegime?: string;
}

export interface DgiiRegistryParseResult {
  format: 'TXT_PIPE' | 'CSV';
  records: DgiiTaxpayerRecord[];
  skipped: number;
}

/**
 * Parsea una línea CSV respetando comillas dobles RFC 4180.
 */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function cleanOptional(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeStatus(raw: string | undefined): string {
  const cleaned = cleanOptional(raw)?.toUpperCase() ?? 'DESCONOCIDO';
  if (cleaned === 'ACTIVO' || cleaned === 'NORMAL') return 'ACTIVO';
  if (cleaned.includes('SUSPEND')) return 'SUSPENDIDO';
  if (cleaned.includes('BAJA') || cleaned.includes('CANCEL')) return 'DADO DE BAJA';
  return cleaned;
}

function detectFormat(sampleLine: string): 'TXT_PIPE' | 'CSV' {
  const pipes = (sampleLine.match(/\|/g) ?? []).length;
  const commas = (sampleLine.match(/,/g) ?? []).length;
  return pipes >= 2 && pipes >= commas ? 'TXT_PIPE' : 'CSV';
}

/**
 * Parsea el padrón diario de contribuyentes de la DGII en formato TXT (delimitado por `|`)
 * o CSV (`RNC_CONTRIBUYENTES.csv`).
 *
 * Estructura habitual TXT DGII (11 columnas):
 *   0: RNC/Cédula | 1: Razón Social | 2: Nombre Comercial | 3: Actividad económica |
 *   4..7: reservadas | 8: Fecha constitución | 9: Estado | 10: Régimen de pago
 *
 * Estructura habitual CSV DGII (7–11 columnas):
 *   RNC, NOMBRE/RAZÓN SOCIAL, NOMBRE COMERCIAL, CATEGORÍA/ACTIVIDAD, ..., ESTADO, RÉGIMEN
 */
export function parseDgiiTaxpayerRegistry(
  content: string,
  explicitFormat?: 'TXT_PIPE' | 'CSV',
): DgiiRegistryParseResult {
  const lines = content.split(/\r?\n/);
  const firstNonEmpty = lines.find((l) => l.trim().length > 0) ?? '';
  const format = explicitFormat ?? detectFormat(firstNonEmpty);

  const records: DgiiTaxpayerRecord[] = [];
  let skipped = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const cols = format === 'TXT_PIPE' ? line.split('|').map((c) => c.trim()) : parseCsvLine(line);
    const rawTaxId = (cols[0] ?? '').replace(/\D+/g, '');

    // Ignorar cabeceras o líneas sin RNC (9 dígitos) ni Cédula (11 dígitos)
    if (rawTaxId.length !== 9 && rawTaxId.length !== 11) {
      skipped++;
      continue;
    }

    const legalName = cleanOptional(cols[1]);
    if (!legalName) {
      skipped++;
      continue;
    }

    const commercialName = cleanOptional(cols[2]);
    const economicActivity = cleanOptional(cols[3]);

    // Los archivos TXT oficiales tienen 11 cols (fecha=8, estado=9, régimen=10).
    // Los CSV simplificados suelen tener 7 cols (fecha=4, estado=5, régimen=6) o 8 cols.
    let registrationDate: string | undefined;
    let rawStatus: string | undefined;
    let paymentRegime: string | undefined;

    if (cols.length >= 11) {
      registrationDate = cleanOptional(cols[8]);
      rawStatus = cols[9];
      paymentRegime = cleanOptional(cols[10]);
    } else if (cols.length >= 7) {
      registrationDate = cleanOptional(cols[4]);
      rawStatus = cols[5];
      paymentRegime = cleanOptional(cols[6]);
    } else if (cols.length >= 5) {
      rawStatus = cols[4];
      paymentRegime = cleanOptional(cols[5]);
    } else {
      rawStatus = 'ACTIVO';
    }

    records.push({
      taxId: rawTaxId,
      legalName,
      commercialName,
      economicActivity,
      registrationDate,
      status: normalizeStatus(rawStatus),
      paymentRegime,
    });
  }

  return { format, records, skipped };
}
