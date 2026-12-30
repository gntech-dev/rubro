import { Body, Controller, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { AccountingService } from './accounting.service';

@ApiTags('accounting-lite')
@UseGuards(RbacGuard)
@RequirePermission('accounting:read')
@Controller('v1/accounting')
export class AccountingController {
  constructor(
    @Inject(AccountingService)
    private readonly accounting: AccountingService,
  ) {}

  @Post('accounts/seed')
  @ApiOperation({ summary: 'Inicializa el catálogo de cuentas estándar PyME RD' })
  seedAccounts(@Body() body: { companyId: string }) {
    return this.accounting.seedStandardAccounts(body?.companyId);
  }

  @Post('accounts')
  @ApiOperation({ summary: 'Crea una cuenta contable personalizada' })
  createAccount(@Body() body: unknown) {
    return this.accounting.createAccount(body);
  }

  @Get('accounts')
  @ApiOperation({ summary: 'Lista el catálogo de cuentas' })
  listAccounts(@Query('companyId') companyId?: string) {
    return this.accounting.listAccounts(companyId);
  }

  @Post('journal-entries')
  @ApiOperation({ summary: 'Registra un asiento manual validando partida doble' })
  postJournalEntry(@Body() body: unknown) {
    return this.accounting.postJournalEntry(body);
  }

  @Get('journal-entries')
  @ApiOperation({ summary: 'Consulta el Libro Diario' })
  listJournalEntries(@Query('companyId') companyId?: string) {
    return this.accounting.listJournalEntries(companyId);
  }

  @Post('auto-post/sale')
  @ApiOperation({ summary: 'Genera asiento automático de venta (e-CF / contado / crédito)' })
  autoPostSale(@Body() body: unknown) {
    return this.accounting.autoPostSale(body);
  }

  @Post('auto-post/purchase')
  @ApiOperation({ summary: 'Genera asiento automático de compra con retenciones ITBIS/ISR' })
  autoPostPurchase(@Body() body: unknown) {
    return this.accounting.autoPostPurchase(body);
  }

  @Post('auto-post/payment')
  @ApiOperation({ summary: 'Genera asiento automático de cobro o pago' })
  autoPostPayment(@Body() body: unknown) {
    return this.accounting.autoPostPayment(body);
  }

  @Post('auto-post/payroll')
  @ApiOperation({ summary: 'Genera asiento automático de nómina (TSS, INFOTEP e ISR)' })
  autoPostPayroll(@Body() body: unknown) {
    return this.accounting.autoPostPayroll(body);
  }

  @Get('reports/general-ledger')
  @ApiOperation({ summary: 'Obtiene el Mayor General con saldo corrido' })
  getGeneralLedger(
    @Query('companyId') companyId: string,
    @Query('accountCode') accountCode?: string,
  ) {
    return this.accounting.getGeneralLedger(companyId, accountCode);
  }

  @Get('reports/trial-balance')
  @ApiOperation({ summary: 'Obtiene el Balance de Comprobación' })
  getTrialBalance(@Query('companyId') companyId: string) {
    return this.accounting.getTrialBalance(companyId);
  }

  @Get('reports/income-statement')
  @ApiOperation({ summary: 'Obtiene el Estado de Resultados' })
  getIncomeStatement(@Query('companyId') companyId: string) {
    return this.accounting.getIncomeStatement(companyId);
  }

  @RequirePermission('pos:operate')
  @Post('pos/sessions/open')
  @ApiOperation({ summary: 'Abre una sesión de caja para el POS ligero' })
  openPosSession(@Body() body: unknown) {
    return this.accounting.openPosSession(body);
  }

  @RequirePermission('pos:operate')
  @Post('pos/checkout')
  @ApiOperation({ summary: 'Registra venta POS, contabiliza automáticamente y genera tickets 58mm/80mm' })
  posCheckout(@Body() body: unknown) {
    return this.accounting.posCheckout(body);
  }

  @RequirePermission('pos:operate')
  @Post('pos/sessions/:id/close')
  @ApiOperation({ summary: 'Realiza arqueo y cierre de caja POS' })
  closePosSession(@Param('id') id: string, @Body() body: unknown) {
    return this.accounting.closePosSession(id, body);
  }
}
