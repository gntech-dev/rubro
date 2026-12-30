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
    const saleCondition = invoice.paymentType === '2' ? 'FACTURA CRÉDITO' : 'FACTURA CONTADO';

    const rawDate = invoice.issueDate.slice(0, 10);
    const dateParts = rawDate.split('-');
    const drDate =
      dateParts.length === 3 ? `${dateParts[2]}-${dateParts[1]}-${dateParts[0]}` : rawDate;

    const rightEdge = width - margin;
    const drawRight = (
      text: string,
      opts: { y: number; size: number; font: typeof fontRegular; color?: ReturnType<typeof rgb> },
    ) => {
      const textWidth = opts.font.widthOfTextAtSize(text, opts.size);
      page.drawText(text, {
        x: rightEdge - textWidth,
        y: opts.y,
        size: opts.size,
        font: opts.font,
        color: opts.color ?? rgb(0.06, 0.09, 0.16),
      });
    };

    // Encabezado Emisor (izquierda) y Comprobante (derecha)
    page.drawText(invoice.emitterLegalName.toUpperCase(), {
      x: margin,
      y,
      size: 14,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    drawRight(docLabel, {
      y,
      size: 9,
      font: fontBold,
      color: rgb(0.02, 0.48, 0.34),
    });
    y -= 16;

    page.drawText(`RNC-${invoice.emitterRnc}`, {
      x: margin,
      y,
      size: 9,
      font: fontRegular,
      color: rgb(0.3, 0.35, 0.42),
    });
    drawRight(`${invoice.isElectronic ? 'e-NCF' : 'NCF'}: ${invoice.eNcf}`, {
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 14;

    const emitterWithContact = invoice as InvoiceRecord & {
      emitterAddress?: string | null;
      emitterPhone?: string | null;
      emitterEmail?: string | null;
    };
    if (emitterWithContact.emitterAddress) {
      page.drawText(emitterWithContact.emitterAddress, {
        x: margin,
        y,
        size: 8,
        font: fontRegular,
        color: rgb(0.3, 0.35, 0.42),
      });
    }
    drawRight(saleCondition, {
      y,
      size: 8,
      font: fontBold,
      color: rgb(0.3, 0.35, 0.42),
    });
    y -= 13;

    const contactLine = [
      emitterWithContact.emitterPhone ? `Tel. ${emitterWithContact.emitterPhone}` : null,
      emitterWithContact.emitterEmail ?? null,
    ]
      .filter(Boolean)
      .join('  ·  ');
    if (contactLine) {
      page.drawText(contactLine, {
        x: margin,
        y,
        size: 8,
        font: fontRegular,
        color: rgb(0.3, 0.35, 0.42),
      });
    }
    drawRight(
      `Fecha Emisión: ${drDate}${invoice.sequenceExpiresAt ? `  ·  Vence: ${invoice.sequenceExpiresAt}` : ''}`,
      {
        y,
        size: 8,
        font: fontRegular,
        color: rgb(0.3, 0.35, 0.42),
      },
    );
    y -= 20;

    // Datos Comprador
    page.drawLine({
      start: { x: margin, y },
      end: { x: rightEdge, y },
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
    page.drawText(`CLIENTE: ${(invoice.buyerLegalName ?? 'CONSUMIDOR FINAL').toUpperCase()}`, {
      x: margin,
      y,
      size: 10,
      font: fontBold,
    });
    y -= 13;
    page.drawText(`RNC / Cédula: ${invoice.buyerTaxId ?? ''}`, {
      x: margin,
      y,
      size: 9,
      font: fontRegular,
    });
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
    page.drawText('CÓDIGO', { x: margin + 4, y, size: 8, font: fontBold });
    page.drawText('DESCRIPCIÓN', { x: margin + 62, y, size: 8, font: fontBold });
    page.drawText('CANT.', { x: 340, y, size: 8, font: fontBold });
    page.drawText('PRECIO', { x: 392, y, size: 8, font: fontBold });
    page.drawText('ITBIS', { x: 454, y, size: 8, font: fontBold });
    page.drawText('TOTAL', { x: 520, y, size: 8, font: fontBold });
    y -= 20;

    for (const line of invoice.lines.slice(0, 20)) {
      const skuText = (line as { sku?: string }).sku ?? String(line.lineNumber);
      page.drawText(skuText.slice(0, 10), { x: margin + 4, y, size: 8, font: fontRegular });
      page.drawText(line.name.toUpperCase().slice(0, 44), {
        x: margin + 62,
        y,
        size: 8,
        font: fontRegular,
      });
      page.drawText(Number(line.quantity).toFixed(2), { x: 340, y, size: 8, font: fontRegular });
      page.drawText(Number(line.unitPrice).toFixed(2), { x: 392, y, size: 8, font: fontRegular });
      page.drawText(Number(line.taxAmount).toFixed(2), { x: 454, y, size: 8, font: fontRegular });
      page.drawText(Number(line.lineTotal).toFixed(2), { x: 520, y, size: 8, font: fontRegular });
      y -= 15;
    }

    y -= 12;
    page.drawLine({
      start: { x: 340, y },
      end: { x: rightEdge, y },
      thickness: 0.75,
      color: rgb(0.85, 0.88, 0.91),
    });
    y -= 16;

    // Totales alineados a la derecha
    const totals: Array<[string, string, boolean]> = [
      ['SUB-TOTAL :', `${invoice.currency} ${Number(invoice.subtotal).toFixed(2)}`, false],
      ['DESCUENTO :', `${invoice.currency} ${Number(invoice.discountTotal).toFixed(2)}`, false],
      ['ITBIS :', `${invoice.currency} ${Number(invoice.taxTotal).toFixed(2)}`, false],
      ['A PAGAR :', `${invoice.currency} ${Number(invoice.grandTotal).toFixed(2)}`, true],
    ];

    for (const [label, value, bold] of totals) {
      page.drawText(label, {
        x: 375,
        y,
        size: bold ? 10 : 9,
        font: bold ? fontBold : fontRegular,
      });
      drawRight(value, {
        y,
        size: bold ? 10 : 9,
        font: bold ? fontBold : fontRegular,
      });
      y -= bold ? 20 : 14;
    }

    // Pie de factura (sin duplicar NCF/e-NCF ya mostrado arriba)
    if (invoice.isElectronic && invoice.qrUrl) {
      const qrPngBuffer = await QRCode.toBuffer(invoice.qrUrl, {
        type: 'png',
        width: 140,
        margin: 1,
      });
      const qrImage = await pdfDoc.embedPng(qrPngBuffer);

      const qrY = 65;
      page.drawImage(qrImage, {
        x: margin,
        y: qrY,
        width: 105,
        height: 105,
      });

      page.drawText(`Código de Seguridad: ${invoice.securityCode}`, {
        x: margin + 120,
        y: qrY + 75,
        size: 9,
        font: fontBold,
      });
      page.drawText('Representación Impresa de Comprobante Fiscal Electrónico (Ley 32-23 DGII)', {
        x: margin + 120,
        y: qrY + 58,
        size: 8,
        font: fontRegular,
        color: rgb(0.35, 0.4, 0.46),
      });
      page.drawText('Escanee el código QR para verificar la validez del e-CF ante Impuestos Internos.', {
        x: margin + 120,
        y: qrY + 42,
        size: 8,
        font: fontRegular,
        color: rgb(0.35, 0.4, 0.46),
      });
    } else if (invoice.isElectronic) {
      page.drawText('PENDIENTE DE FIRMA Y ENVÍO - SIN VALOR FISCAL', {
        x: margin,
        y: 80,
        size: 10,
        font: fontBold,
      });
    } else {
      page.drawText('Comprobante Fiscal Tradicional Serie B', {
        x: margin,
        y: 80,
        size: 9,
        font: fontBold,
        color: rgb(0.06, 0.09, 0.16),
      });
    }

    const thanks = 'Gracias por Preferirnos';
    const thanksWidth = fontRegular.widthOfTextAtSize(thanks, 9);
    page.drawText(thanks, {
      x: (width - thanksWidth) / 2,
      y: 36,
      size: 9,
      font: fontRegular,
      color: rgb(0.3, 0.35, 0.42),
    });

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }
}
