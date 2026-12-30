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

const utf8FatalDecoder = new TextDecoder('utf-8', { fatal: true });
const win1252Decoder = new TextDecoder('windows-1252');

/**
 * Decodifica bytes del padrón DGII respetando caracteres especiales en español (Ñ, á, é, í, ó, ú, ü).
 * Los archivos oficiales de la DGII suelen venir en Windows-1252 / ISO-8859-1.
 * Intenta UTF-8 estricto primero y, si detecta bytes inválidos, decodifica como Windows-1252.
 */
export function decodeDgiiRegistryBuffer(bytes: Uint8Array): string {
  try {
    return utf8FatalDecoder.decode(bytes).normalize('NFC');
  } catch {
    return win1252Decoder.decode(bytes).normalize('NFC');
  }
}

function cleanOptional(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim().replace(/\s+/g, ' ').normalize('NFC');
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeStatus(raw: string | undefined): string {
  const cleaned = cleanOptional(raw)?.toUpperCase() ?? 'DESCONOCIDO';
  if (cleaned === 'ACTIVO' || cleaned === 'NORMAL') return 'ACTIVO';
  if (cleaned.includes('SUSPEND')) return 'SUSPENDIDO';
  if (cleaned.includes('BAJA') || cleaned.includes('CANCEL')) return 'DADO DE BAJA';
  return cleaned;
}

/**
 * Detecta si una línea de muestra corresponde a TXT delimitado por `|` o a CSV.
 */
export function detectDgiiRegistryFormat(sampleLine: string): 'TXT_PIPE' | 'CSV' {
  const pipes = (sampleLine.match(/\|/g) ?? []).length;
  const commas = (sampleLine.match(/,/g) ?? []).length;
  return pipes >= 2 && pipes >= commas ? 'TXT_PIPE' : 'CSV';
}

/**
 * Parsea una sola línea del padrón DGII (ideal para lectura en streaming de archivos grandes >25 MB).
 * Retorna `null` si la línea está vacía, es cabecera o no contiene un RNC/Cédula válido.
 */
export function parseDgiiTaxpayerLine(
  rawLine: string,
  format: 'TXT_PIPE' | 'CSV',
): DgiiTaxpayerRecord | null {
  const line = rawLine.replace(/^\uFEFF/, '').trim();
  if (!line) return null;

  const cols = format === 'TXT_PIPE' ? line.split('|').map((c) => c.trim()) : parseCsvLine(line);
  const rawTaxId = (cols[0] ?? '').replace(/\D+/g, '');

  // Ignorar cabeceras o líneas sin RNC (9 dígitos) ni Cédula (11 dígitos)
  if (rawTaxId.length !== 9 && rawTaxId.length !== 11) {
    return null;
  }

  const legalName = cleanOptional(cols[1]);
  if (!legalName) {
    return null;
  }

  const commercialName = cleanOptional(cols[2]);
  const economicActivity = cleanOptional(cols[3]);

  // TXT oficial DGII: 11 cols (fecha=8, estado=9, régimen=10).
  // CSV simplificado: 7 cols (fecha=4, estado=5, régimen=6) o 5–6 cols.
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

  return {
    taxId: rawTaxId,
    legalName,
    commercialName,
    economicActivity,
    registrationDate,
    status: normalizeStatus(rawStatus),
    paymentRegime,
  };
}

export interface DgiiRegistryParseOptions {
  format?: 'TXT_PIPE' | 'CSV';
  /** Si es `true`, solo conserva contribuyentes con estado `ACTIVO`. */
  activeOnly?: boolean;
}

/**
 * Parsea el padrón diario de contribuyentes de la DGII en formato TXT (delimitado por `|`)
 * o CSV (`RNC_CONTRIBUYENTES.csv`).
 */
export function parseDgiiTaxpayerRegistry(
  content: string,
  explicitFormatOrOptions?: 'TXT_PIPE' | 'CSV' | DgiiRegistryParseOptions,
): DgiiRegistryParseResult {
  const options: DgiiRegistryParseOptions =
    typeof explicitFormatOrOptions === 'string'
      ? { format: explicitFormatOrOptions }
      : (explicitFormatOrOptions ?? {});
  const activeOnly = options.activeOnly ?? false;

  const lines = content.split(/\r?\n/);
  const firstNonEmpty = lines.find((l) => l.trim().length > 0) ?? '';
  const format = options.format ?? detectDgiiRegistryFormat(firstNonEmpty);

  const records: DgiiTaxpayerRecord[] = [];
  let skipped = 0;

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;
    const parsed = parseDgiiTaxpayerLine(rawLine, format);
    if (!parsed || (activeOnly && parsed.status !== 'ACTIVO')) {
      skipped++;
      continue;
    }
    records.push(parsed);
  }

  return { format, records, skipped };
}
