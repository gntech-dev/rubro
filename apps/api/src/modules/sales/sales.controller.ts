import { Body, Controller, Get, Inject, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { InvoicePdfService } from './invoice-pdf.service';
import { SalesService } from './sales.service';

@ApiTags('sales')
@UseGuards(RbacGuard)
@Controller('v1/sales')
export class SalesController {
  constructor(
    @Inject(SalesService) private readonly salesService: SalesService,
    @Inject(InvoicePdfService) private readonly invoicePdfService: InvoicePdfService,
  ) {}

  @Post('quotes')
  @RequirePermission('sales:write')
  @ApiOperation({ summary: 'Crea una cotización comercial' })
  createQuote(@Body() body: unknown) {
    return this.salesService.createQuote(body);
  }

  @Get('quotes')
  @RequirePermission('sales:read')
  @ApiOperation({ summary: 'Lista las cotizaciones' })
  listQuotes(@Query('companyId') companyId?: string) {
    return this.salesService.listQuotes(companyId);
  }

  @Post('quotes/:id/convert-to-invoice')
  @RequirePermission('sales:write')
  @ApiOperation({ summary: 'Convierte una cotización en factura electrónica (E31/E32)' })
  convertQuote(
    @Param('id') id: string,
    @Body() body: { documentType?: 'E31' | 'E32' } = {},
  ) {
    return this.salesService.convertQuoteToInvoice(id, body?.documentType ?? 'E31');
  }

  @Post('invoices')
  @RequirePermission('sales:write')
  @ApiOperation({ summary: 'Emite una factura electrónica E31 o E32 con XML e-CF y QR DGII' })
  createInvoice(@Body() body: unknown) {
    return this.salesService.createInvoice(body);
  }

  @Get('invoices')
  @RequirePermission('sales:read')
  @ApiOperation({ summary: 'Lista las facturas electrónicas emitidas' })
  listInvoices(@Query('companyId') companyId?: string) {
    return this.salesService.listInvoices(companyId);
  }

  @Get('invoices/:id')
  @RequirePermission('sales:read')
  @ApiOperation({ summary: 'Obtiene una factura electrónica por ID' })
  getInvoice(@Param('id') id: string) {
    return this.salesService.getInvoiceById(id);
  }

  @Post('invoices/:id/credit-note')
  @RequirePermission('sales:write')
  @ApiOperation({ summary: 'Emite una Nota de Crédito Electrónica (E34) referenciando una factura' })
  createCreditNote(@Param('id') id: string, @Body() body: unknown) {
    return this.salesService.createCreditNote(id, body);
  }

  @Get('invoices/:id/pdf')
  @RequirePermission('sales:read')
  @ApiOperation({ summary: 'Descarga la Representación Impresa (PDF con código QR DGII)' })
  async downloadInvoicePdf(@Param('id') id: string, @Res() reply: FastifyReply) {
    const invoice = await this.salesService.getInvoiceById(id);
    const pdfBuffer = await this.invoicePdfService.renderInvoicePdf(invoice);

    reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', `inline; filename="${invoice.eNcf}.pdf"`)
      .send(pdfBuffer);
  }
}
