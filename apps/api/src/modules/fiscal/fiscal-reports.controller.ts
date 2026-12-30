import { Body, Controller, Get, Inject, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { FiscalReportsService } from './fiscal-reports.service';

@ApiTags('fiscal-do')
@UseGuards(RbacGuard)
@RequirePermission('fiscal:read')
@Controller('v1/fiscal')
export class FiscalReportsController {
  constructor(
    @Inject(FiscalReportsService)
    private readonly fiscalReports: FiscalReportsService,
  ) {}

  @Post('special-ecf')
  @RequirePermission('fiscal:emit')
  @ApiOperation({ summary: 'Emite comprobante electrónico E41 (Compras) o E43 (Gastos Menores)' })
  issueSpecialEcf(@Body() body: unknown) {
    return this.fiscalReports.issueSpecialEcf(body);
  }

  @Get('special-ecf')
  @ApiOperation({ summary: 'Lista comprobantes especiales E41 y E43 emitidos' })
  listSpecialEcf(@Query('companyId') companyId?: string) {
    return this.fiscalReports.listSpecialEcf(companyId);
  }

  @RequirePermission('fiscal:emit')
  @Post('voids')
  @ApiOperation({ summary: 'Registra un comprobante fiscal anulado para el Formato 608' })
  recordVoid(@Body() body: unknown) {
    return this.fiscalReports.recordVoid(body);
  }

  @RequirePermission('fiscal:emit')
  @Post('foreign-payments')
  @ApiOperation({ summary: 'Registra un pago al exterior (retención 27% ISR Art. 305) para 609' })
  recordForeignPayment(@Body() body: unknown) {
    return this.fiscalReports.recordForeignPayment(body);
  }

  @Get('reports/606')
  @ApiOperation({ summary: 'Genera el Formato 606 (Compras) en formato TXT DGII' })
  getReport606(
    @Query('companyId') companyId: string,
    @Query('period') period: string,
    @Query('companyTaxId') companyTaxId?: string,
  ) {
    return this.fiscalReports.getReport606(companyId, period, companyTaxId);
  }

  @Get('reports/607')
  @ApiOperation({ summary: 'Genera el Formato 607 (Ventas serie B en contingencia)' })
  getReport607(
    @Query('companyId') companyId: string,
    @Query('period') period: string,
    @Query('companyTaxId') companyTaxId?: string,
    @Query('includeEcf') includeEcf?: string,
  ) {
    return this.fiscalReports.getReport607(
      companyId,
      period,
      companyTaxId,
      includeEcf === 'true',
    );
  }

  @Get('reports/608')
  @ApiOperation({ summary: 'Genera el Formato 608 (Comprobantes Anulados) en formato TXT DGII' })
  getReport608(
    @Query('companyId') companyId: string,
    @Query('period') period: string,
    @Query('companyTaxId') companyTaxId?: string,
  ) {
    return this.fiscalReports.getReport608(companyId, period, companyTaxId);
  }

  @Get('reports/609')
  @ApiOperation({ summary: 'Genera el Formato 609 (Pagos al Exterior) en formato TXT DGII' })
  getReport609(
    @Query('companyId') companyId: string,
    @Query('period') period: string,
    @Query('companyTaxId') companyTaxId?: string,
  ) {
    return this.fiscalReports.getReport609(companyId, period, companyTaxId);
  }

  @Get('reports/tax-drafts')
  @ApiOperation({ summary: 'Genera borradores mensuales consolidados de IT-1 e IR-17' })
  getTaxDrafts(@Query('companyId') companyId: string, @Query('period') period: string) {
    return this.fiscalReports.getTaxDrafts(companyId, period);
  }
}
