import { Injectable } from '@nestjs/common';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PayrollRunLineRecord, PayrollRunRecord } from '../store/phase4-store.service';

@Injectable()
export class PayslipPdfService {
  /**
   * Genera el recibo de pago de nómina RD (PDF) usando pdf-lib.
   */
  async renderPayslipPdf(run: PayrollRunRecord, line: PayrollRunLineRecord): Promise<Buffer> {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([612, 792]);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const { width, height } = page.getSize();
    const margin = 42;
    let y = height - margin;

    page.drawText('RECIBO DE PAGO DE NOMINA', {
      x: margin,
      y,
      size: 16,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    page.drawText(run.runNumber, {
      x: width - margin - 120,
      y,
      size: 12,
      font: fontBold,
      color: rgb(0.02, 0.48, 0.34),
    });
    y -= 20;

    page.drawText(`Periodo: ${run.periodLabel} (${run.periodStart} al ${run.periodEnd})`, {
      x: margin,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.3, 0.35, 0.42),
    });
    page.drawText(`Fecha Pago: ${run.payDate}`, {
      x: width - margin - 140,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.3, 0.35, 0.42),
    });
    y -= 22;

    page.drawLine({
      start: { x: margin, y },
      end: { x: width - margin, y },
      thickness: 0.75,
      color: rgb(0.85, 0.88, 0.91),
    });
    y -= 18;

    const infoRows = [
      `Empleado: ${line.employeeName}`,
      `Cedula: ${line.cedula}    NSS: ${line.nss ?? 'N/A'}`,
      `Cargo: ${line.position}    Frecuencia: ${run.frequency}`,
    ];
    for (const row of infoRows) {
      page.drawText(row, {
        x: margin,
        y,
        size: 10,
        font: fontRegular,
        color: rgb(0.12, 0.16, 0.24),
      });
      y -= 16;
    }

    y -= 12;

    const drawSectionHeader = (title: string) => {
      page.drawText(title, {
        x: margin,
        y,
        size: 11,
        font: fontBold,
        color: rgb(0.06, 0.09, 0.16),
      });
      y -= 16;
    };

    const drawItem = (label: string, value: string, bold = false) => {
      page.drawText(label, {
        x: margin + 8,
        y,
        size: 10,
        font: bold ? fontBold : fontRegular,
        color: rgb(0.18, 0.22, 0.3),
      });
      page.drawText(`RD$ ${Number(value).toFixed(2)}`, {
        x: width - margin - 120,
        y,
        size: 10,
        font: bold ? fontBold : fontRegular,
        color: rgb(0.06, 0.09, 0.16),
      });
      y -= 15;
    };

    drawSectionHeader('Ingresos');
    drawItem('Salario Base', line.baseSalaryDop);
    drawItem('Otros Ingresos / Horas Extras', line.extraEarningsDop);
    drawItem('Total Devengado (Bruto)', line.grossTotalDop, true);
    y -= 10;

    drawSectionHeader('Descuentos del Trabajador (TSS / ISR)');
    drawItem('AFP Trabajador (2.87%)', line.employeeAfpDop);
    drawItem('SFS / ARS Trabajador (3.04%)', line.employeeSfsDop);
    drawItem('ISR Salarial Retenido (DGII)', line.isrWithheldDop);
    drawItem('Otras Deducciones / Prestamos', line.otherDeductionsDop);
    y -= 10;

    page.drawLine({
      start: { x: margin, y },
      end: { x: width - margin, y },
      thickness: 1,
      color: rgb(0.02, 0.48, 0.34),
    });
    y -= 20;

    page.drawText('NETO A PAGAR', {
      x: margin,
      y,
      size: 13,
      font: fontBold,
      color: rgb(0.02, 0.48, 0.34),
    });
    page.drawText(`RD$ ${Number(line.netPayDop).toFixed(2)}`, {
      x: width - margin - 130,
      y,
      size: 13,
      font: fontBold,
      color: rgb(0.02, 0.48, 0.34),
    });
    y -= 32;

    drawSectionHeader('Aportes Patronales Informativos (No descontados al empleado)');
    drawItem('AFP Empleador (7.10%)', line.employerAfpDop);
    drawItem('SFS Empleador (7.09%)', line.employerSfsDop);
    drawItem('SRL / IDOPPRIL', line.employerSrlDop);
    drawItem('INFOTEP Empleador (1.00%)', line.employerInfotepDop);
    drawItem('Costo Total Empresa', line.totalEmployerCostDop, true);

    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }
}
