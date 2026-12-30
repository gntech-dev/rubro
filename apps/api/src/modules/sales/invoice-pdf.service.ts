import { Injectable } from '@nestjs/common';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import type { InvoiceRecord } from '../store/phase1-store.service';

@Injectable()
export class InvoicePdfService {
  /**
   * Genera una Representación Impresa (RI) en PDF con código QR DGII embebido.
   */
  async renderInvoicePdf(invoice: InvoiceRecord): Promise<Buffer> {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([612, 792]); // Carta (Letter)
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const { width, height } = page.getSize();
    const margin = 40;
    let y = height - margin;

    const docLabels: Record<string, string> = {
      E31: 'FACTURA DE CRÉDITO FISCAL ELECTRÓNICA',
      E32: 'FACTURA DE CONSUMO ELECTRÓNICA',
      E33: 'NOTA DE DÉBITO ELECTRÓNICA',
      E34: 'NOTA DE CRÉDITO ELECTRÓNICA',
      B01: 'FACTURA DE CRÉDITO FISCAL (NCF)',
      B02: 'FACTURA DE CONSUMO (NCF)',
      B03: 'NOTA DE DÉBITO (NCF)',
      B04: 'NOTA DE CRÉDITO (NCF)',
      B14: 'COMPROBANTE REGÍMENES ESPECIALES (NCF)',
      B15: 'COMPROBANTE GUBERNAMENTAL (NCF)',
    };
    const docLabel = docLabels[invoice.documentType] ?? 'COMPROBANTE FISCAL';

    // Encabezado Emisor
    page.drawText(invoice.emitterLegalName, {
      x: margin,
      y,
      size: 16,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    page.drawText(docLabel, {
      x: width - margin - 260,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.02, 0.48, 0.34),
    });
    y -= 18;

    page.drawText(`RNC Emisor: ${invoice.emitterRnc}`, {
      x: margin,
      y,
      size: 9,
      font: fontRegular,
      color: rgb(0.3, 0.35, 0.42),
    });
    page.drawText(`${invoice.isElectronic ? 'e-NCF' : 'NCF'}: ${invoice.eNcf}`, {
      x: width - margin - 260,
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 15;

    page.drawText(
      `Fecha Emisión: ${invoice.issueDate.slice(0, 10)}${invoice.sequenceExpiresAt ? `  ·  Vence: ${invoice.sequenceExpiresAt}` : ''}`,
      {
        x: width - margin - 260,
        y,
        size: 9,
        font: fontRegular,
        color: rgb(0.3, 0.35, 0.42),
      },
    );
    y -= 24;

    // Datos Comprador
    page.drawLine({
      start: { x: margin, y },
      end: { x: width - margin, y },
      thickness: 0.75,
      color: rgb(0.85, 0.88, 0.91),
    });
    y -= 16;

    page.drawText('DATOS DEL CLIENTE', {
      x: margin,
      y,
      size: 8,
      font: fontBold,
      color: rgb(0.4, 0.45, 0.52),
    });
    y -= 14;
    page.drawText(invoice.buyerLegalName ?? 'Consumidor Final', {
      x: margin,
      y,
      size: 10,
      font: fontBold,
    });
    if (invoice.buyerTaxId) {
      y -= 13;
      page.drawText(`RNC / Cédula: ${invoice.buyerTaxId}`, {
        x: margin,
        y,
        size: 9,
        font: fontRegular,
      });
    }
    if (invoice.referenceENcf) {
      y -= 13;
      page.drawText(
        `Comprobante Modificado: ${invoice.referenceENcf} (Código ${invoice.modificationCode ?? '1'})`,
        {
          x: margin,
          y,
          size: 9,
          font: fontRegular,
          color: rgb(0.6, 0.15, 0.15),
        },
      );
    }
    y -= 24;

    // Tabla de ítems
    page.drawRectangle({
      x: margin,
      y: y - 4,
      width: width - margin * 2,
      height: 18,
      color: rgb(0.95, 0.96, 0.98),
    });
    page.drawText('#', { x: margin + 4, y, size: 8, font: fontBold });
    page.drawText('Descripción', { x: margin + 24, y, size: 8, font: fontBold });
    page.drawText('Cant.', { x: 340, y, size: 8, font: fontBold });
    page.drawText('Precio', { x: 390, y, size: 8, font: fontBold });
    page.drawText('ITBIS', { x: 455, y, size: 8, font: fontBold });
    page.drawText('Total', { x: 515, y, size: 8, font: fontBold });
    y -= 20;

    for (const line of invoice.lines.slice(0, 20)) {
      page.drawText(String(line.lineNumber), { x: margin + 4, y, size: 8, font: fontRegular });
      page.drawText(line.name.slice(0, 48), { x: margin + 24, y, size: 8, font: fontRegular });
      page.drawText(line.quantity, { x: 340, y, size: 8, font: fontRegular });
      page.drawText(line.unitPrice, { x: 390, y, size: 8, font: fontRegular });
      page.drawText(line.taxAmount, { x: 455, y, size: 8, font: fontRegular });
      page.drawText(line.lineTotal, { x: 515, y, size: 8, font: fontRegular });
      y -= 15;
    }

    y -= 12;
    page.drawLine({
      start: { x: 340, y },
      end: { x: width - margin, y },
      thickness: 0.75,
      color: rgb(0.85, 0.88, 0.91),
    });
    y -= 16;

    // Totales
    const totals: Array<[string, string, boolean]> = [
      ['Subtotal:', `${invoice.currency} ${invoice.subtotal}`, false],
      ['Descuento:', `${invoice.currency} ${invoice.discountTotal}`, false],
      ['Total ITBIS:', `${invoice.currency} ${invoice.taxTotal}`, false],
      ['TOTAL A PAGAR:', `${invoice.currency} ${invoice.grandTotal}`, true],
    ];

    for (const [label, value, bold] of totals) {
      page.drawText(label, {
        x: 370,
        y,
        size: bold ? 10 : 9,
        font: bold ? fontBold : fontRegular,
      });
      page.drawText(value, {
        x: 470,
        y,
        size: bold ? 10 : 9,
        font: bold ? fontBold : fontRegular,
      });
      y -= bold ? 20 : 14;
    }

    // Código QR DGII (solo para comprobantes electrónicos e-CF)
    if (invoice.isElectronic && invoice.qrUrl) {
      const qrPngBuffer = await QRCode.toBuffer(invoice.qrUrl, {
        type: 'png',
        width: 140,
        margin: 1,
      });
      const qrImage = await pdfDoc.embedPng(qrPngBuffer);

      const qrY = 60;
      page.drawImage(qrImage, {
        x: margin,
        y: qrY,
        width: 110,
        height: 110,
      });

      page.drawText(`Código de Seguridad: ${invoice.securityCode}`, {
        x: margin + 126,
        y: qrY + 80,
        size: 9,
        font: fontBold,
      });
      page.drawText('Representación Impresa de Comprobante Fiscal Electrónico (Ley 32-23 DGII)', {
        x: margin + 126,
        y: qrY + 62,
        size: 8,
        font: fontRegular,
        color: rgb(0.35, 0.4, 0.46),
      });
      page.drawText('Escanee el código QR para verificar la validez del e-CF ante Impuestos Internos.', {
        x: margin + 126,
        y: qrY + 46,
        size: 8,
        font: fontRegular,
        color: rgb(0.35, 0.4, 0.46),
      });
    } else if (invoice.isElectronic) {
      page.drawText('PENDIENTE DE FIRMA Y ENVÍO - SIN VALOR FISCAL', {
        x: margin, y: 90, size: 10, font: fontBold,
      });
    } else {
      page.drawText('Comprobante Fiscal Tradicional Serie B', {
        x: margin,
        y: 90,
        size: 9,
        font: fontBold,
        color: rgb(0.06, 0.09, 0.16),
      });
      page.drawText(
        `NCF: ${invoice.eNcf}${invoice.sequenceExpiresAt ? `  ·  Válido hasta: ${invoice.sequenceExpiresAt}` : ''}`,
        {
          x: margin,
          y: 74,
          size: 8,
          font: fontRegular,
          color: rgb(0.35, 0.4, 0.46),
        },
      );
    }

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }
}
