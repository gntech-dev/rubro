import type { CurrencyCode } from '@rubro/core-domain';
import type { TaxRateCategory } from '@rubro/fiscal-engine';
import type { DoEcfTypeCode } from './fiscal-sequence.js';
import { DO_TIMEZONE } from './parameters.js';
import { normalizeDominicanId } from './tax-id.js';

export type DgiiEnvironment = 'precert' | 'cert' | 'prod';

export interface EcfPartyInput {
  taxId: string;
  legalName: string;
  tradeName?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export interface EcfLineItemInput {
  lineNumber: number;
  name: string;
  description?: string;
  itemType: 'PRODUCT' | 'SERVICE';
  quantity: string;
  unitPrice: string;
  discountAmount?: string;
  taxCategory: TaxRateCategory;
  taxRatePercent: string;
  taxableAmount: string;
  taxAmount: string;
}

export interface EcfReferenceInput {
  modifiedEcfNumber: string;
  modifiedIssueDate: Date;
  modificationCode: '1' | '2' | '3' | '4' | '5'; // 1=Anula, 2=Corrige texto, 3=Corrige montos, etc.
  reason: string;
}

export interface EcfXmlInput {
  ecfType: DoEcfTypeCode;
  eNcf: string;
  sequenceExpirationDate?: Date;
  issueDate: Date;
  currency: CurrencyCode;
  exchangeRate?: string;
  paymentType?: '1' | '2' | '3'; // 1=Contado, 2=Crédito, 3=Gratuito
  emitter: EcfPartyInput;
  buyer?: EcfPartyInput;
  items: EcfLineItemInput[];
  taxableBase18: string;
  taxableBase16: string;
  exemptAmount: string;
  itbis18: string;
  itbis16: string;
  totalItbis: string;
  totalAmount: string;
  reference?: EcfReferenceInput;
  signatureDateTime?: Date;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatDgiiDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: DO_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);

  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${day}-${month}-${year}`;
}

export function formatDgiiDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: DO_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const second = parts.find((p) => p.type === 'second')?.value ?? '00';
  return `${day}-${month}-${year} ${hour}:${minute}:${second}`;
}

function getBillingIndicator(category: TaxRateCategory): '1' | '2' | '3' | '4' {
  switch (category) {
    case 'STANDARD':
      return '1'; // ITBIS 18%
    case 'REDUCED':
      return '2'; // ITBIS 16%
    case 'ZERO':
      return '3'; // Tasa 0%
    case 'EXEMPT':
      return '4'; // Exento
  }
}

function toMoneyString(value: string): string {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
}

/**
 * Construye un XML e-CF conforme a la estructura oficial de DGII (Ley 32-23).
 * Compatible con navegador y servidor (sin dependencias Node.js).
 */
export function buildEcfXml(input: EcfXmlInput): string {
  if (input.items.length === 0) {
    throw new Error('El comprobante e-CF debe contener al menos una línea de detalle.');
  }

  if (input.ecfType === '31' && !input.buyer) {
    throw new Error('El comprobante E31 (Crédito Fiscal) requiere datos del comprador.');
  }

  if ((input.ecfType === '33' || input.ecfType === '34') && !input.reference) {
    throw new Error(
      `El comprobante E${input.ecfType} requiere información de referencia al comprobante modificado.`,
    );
  }

  const emitterRnc = normalizeDominicanId(input.emitter.taxId);
  const issueDate = formatDgiiDate(input.issueDate);
  const signatureDateTime = formatDgiiDateTime(input.signatureDateTime ?? input.issueDate);
  const paymentType = input.paymentType ?? '1';

  const expirationXml = input.sequenceExpirationDate
    ? `<FechaVencimientoSecuencia>${formatDgiiDate(input.sequenceExpirationDate)}</FechaVencimientoSecuencia>`
    : '';

  const buyerXml = input.buyer
    ? [
        '<Comprador>',
        `<RNCComprador>${escapeXml(normalizeDominicanId(input.buyer.taxId))}</RNCComprador>`,
        `<RazonSocialComprador>${escapeXml(input.buyer.legalName)}</RazonSocialComprador>`,
        input.buyer.email ? `<CorreoComprador>${escapeXml(input.buyer.email)}</CorreoComprador>` : '',
        input.buyer.address
          ? `<DireccionComprador>${escapeXml(input.buyer.address)}</DireccionComprador>`
          : '',
        '</Comprador>',
      ]
        .filter(Boolean)
        .join('')
    : '';

  const currencyXml =
    input.currency !== 'DOP'
      ? `<OtraMoneda><TipoMoneda>${escapeXml(input.currency)}</TipoMoneda><TipoCambio>${escapeXml(
          input.exchangeRate ?? '1.0000',
        )}</TipoCambio></OtraMoneda>`
      : '';

  const itemsXml = input.items
    .map((item) => {
      const indicadorFacturacion = getBillingIndicator(item.taxCategory);
      const indicadorBienOServicio = item.itemType === 'PRODUCT' ? '1' : '2';
      const discountXml =
        item.discountAmount && Number(item.discountAmount) > 0
          ? `<DescuentoMonto>${toMoneyString(item.discountAmount)}</DescuentoMonto>`
          : '';
      const descXml = item.description
        ? `<DescripcionItem>${escapeXml(item.description)}</DescripcionItem>`
        : '';

      return [
        '<Item>',
        `<NumeroLinea>${item.lineNumber}</NumeroLinea>`,
        `<IndicadorFacturacion>${indicadorFacturacion}</IndicadorFacturacion>`,
        `<NombreItem>${escapeXml(item.name)}</NombreItem>`,
        `<IndicadorBienoServicio>${indicadorBienOServicio}</IndicadorBienoServicio>`,
        descXml,
        `<CantidadItem>${Number(item.quantity).toFixed(2)}</CantidadItem>`,
        `<PrecioUnitarioItem>${Number(item.unitPrice).toFixed(4)}</PrecioUnitarioItem>`,
        discountXml,
        `<MontoItem>${toMoneyString(item.taxableAmount)}</MontoItem>`,
        '</Item>',
      ]
        .filter(Boolean)
        .join('');
    })
    .join('');

  const referenceXml = input.reference
    ? [
        '<InformacionReferencia>',
        `<NCFModificado>${escapeXml(input.reference.modifiedEcfNumber)}</NCFModificado>`,
        `<FechaNCFModificado>${formatDgiiDate(input.reference.modifiedIssueDate)}</FechaNCFModificado>`,
        `<CodigoModificacion>${input.reference.modificationCode}</CodigoModificacion>`,
        `<RazonModificacion>${escapeXml(input.reference.reason)}</RazonModificacion>`,
        '</InformacionReferencia>',
      ].join('')
    : '';

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<ECF>',
    '<Encabezado>',
    '<Version>1.0</Version>',
    '<IdDoc>',
    `<TipoeCF>${input.ecfType}</TipoeCF>`,
    `<eNCF>${escapeXml(input.eNcf)}</eNCF>`,
    expirationXml,
    `<TipoPago>${paymentType}</TipoPago>`,
    '</IdDoc>',
    '<Emisor>',
    `<RNCEmisor>${escapeXml(emitterRnc)}</RNCEmisor>`,
    `<RazonSocialEmisor>${escapeXml(input.emitter.legalName)}</RazonSocialEmisor>`,
    input.emitter.tradeName
      ? `<NombreComercial>${escapeXml(input.emitter.tradeName)}</NombreComercial>`
      : '',
    input.emitter.address
      ? `<DireccionEmisor>${escapeXml(input.emitter.address)}</DireccionEmisor>`
      : '',
    input.emitter.email
      ? `<CorreoEmisor>${escapeXml(input.emitter.email)}</CorreoEmisor>`
      : '',
    `<FechaEmision>${issueDate}</FechaEmision>`,
    '</Emisor>',
    buyerXml,
    '<Totales>',
    `<MontoGravadoTotal>${toMoneyString(
      String(Number(input.taxableBase18) + Number(input.taxableBase16)),
    )}</MontoGravadoTotal>`,
    `<MontoGravadoI1>${toMoneyString(input.taxableBase18)}</MontoGravadoI1>`,
    `<MontoGravadoI2>${toMoneyString(input.taxableBase16)}</MontoGravadoI2>`,
    `<MontoExento>${toMoneyString(input.exemptAmount)}</MontoExento>`,
    `<ITBIS1>18</ITBIS1>`,
    `<ITBIS2>16</ITBIS2>`,
    `<TotalITBIS>${toMoneyString(input.totalItbis)}</TotalITBIS>`,
    `<TotalITBIS1>${toMoneyString(input.itbis18)}</TotalITBIS1>`,
    `<TotalITBIS2>${toMoneyString(input.itbis16)}</TotalITBIS2>`,
    `<MontoTotal>${toMoneyString(input.totalAmount)}</MontoTotal>`,
    '</Totales>',
    currencyXml,
    '</Encabezado>',
    `<DetallesItems>${itemsXml}</DetallesItems>`,
    referenceXml,
    `<FechaHoraFirma>${signatureDateTime}</FechaHoraFirma>`,
    '</ECF>',
  ]
    .filter(Boolean)
    .join('');
}

export interface DgiiQrUrlInput {
  environment: DgiiEnvironment;
  emitterRnc: string;
  buyerTaxId?: string;
  eNcf: string;
  issueDate: Date;
  grandTotal: string;
  signatureDateTime: Date;
  securityCode: string;
  isConsumptionSummary?: boolean;
}

const DGII_QR_HOST: Record<DgiiEnvironment, string> = {
  precert: 'https://ecf.dgii.gov.do/testecf',
  cert: 'https://ecf.dgii.gov.do/certecf',
  prod: 'https://ecf.dgii.gov.do/ecf',
};

/**
 * Construye la URL oficial del código QR de consulta de timbre electrónico DGII.
 */
export function buildDgiiQrUrl(input: DgiiQrUrlInput): string {
  const host = DGII_QR_HOST[input.environment];
  const path = input.isConsumptionSummary
    ? '/ConsultaTimbreFC'
    : '/ConsultaTimbre';

  const params = new URLSearchParams();
  params.set('RncEmisor', normalizeDominicanId(input.emitterRnc));
  if (input.buyerTaxId && !input.isConsumptionSummary) {
    params.set('RncComprador', normalizeDominicanId(input.buyerTaxId));
  }
  params.set('ENCF', input.eNcf);
  if (!input.isConsumptionSummary) {
    params.set('FechaEmision', formatDgiiDate(input.issueDate));
  }
  params.set('MontoTotal', toMoneyString(input.grandTotal));
  if (!input.isConsumptionSummary) {
    params.set('FechaFirma', formatDgiiDateTime(input.signatureDateTime));
  }
  params.set('CodigoSeguridad', input.securityCode);

  return `${host}${path}?${params.toString()}`;
}
