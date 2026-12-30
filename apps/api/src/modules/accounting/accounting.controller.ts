import { Body, Controller, Headers, Req, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { AccountingService } from './accounting.service';

type PosRequest = { actorUserId?: string; actorRole?: string; actorUserName?: string };

@ApiTags('accounting-lite')
@UseGuards(RbacGuard)
@RequirePermission('accounting:read')
@Controller('v1/accounting')
export class AccountingController {
  constructor(
    @Inject(AccountingService)
    private readonly accounting: AccountingService,
  ) {}

  @RequirePermission('accounting:write')
  @Post('accounts/seed')
  @ApiOperation({ summary: 'Inicializa el catálogo de cuentas estándar PyME RD' })
  seedAccounts(@Body() body: { companyId: string }) {
    return this.accounting.seedStandardAccounts(body?.companyId);
  }

  @RequirePermission('accounting:write')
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

  @RequirePermission('accounting:write')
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

  @RequirePermission('accounting:write')
  @Post('auto-post/sale')
  @ApiOperation({ summary: 'Genera asiento automático de venta (e-CF / contado / crédito)' })
  autoPostSale(@Body() body: unknown) {
    return this.accounting.autoPostSale(body);
  }

  @RequirePermission('accounting:write')
  @Post('auto-post/purchase')
  @ApiOperation({ summary: 'Genera asiento automático de compra con retenciones ITBIS/ISR' })
  autoPostPurchase(@Body() body: unknown) {
    return this.accounting.autoPostPurchase(body);
  }

  @RequirePermission('accounting:write')
  @Post('auto-post/payment')
  @ApiOperation({ summary: 'Genera asiento automático de cobro o pago' })
  autoPostPayment(@Body() body: unknown) {
    return this.accounting.autoPostPayment(body);
  }

  @RequirePermission('accounting:write')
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
  @Get('pos/held-carts')
  listHeld(@Req() req: PosRequest) {
    return this.accounting.listHeld(req.actorUserId);
  }

  @RequirePermission('pos:operate')
  @Post('pos/held-carts')
  suspend(@Req() req: PosRequest, @Body() body: unknown) {
    return this.accounting.suspend(body, req.actorUserId, req.actorRole);
  }

  @RequirePermission('pos:operate')
  @Post('pos/held-carts/:id/resume')
  resume(@Req() req: PosRequest, @Param('id') id: string, @Body('sessionId') sessionId: string) {
    return this.accounting.resume(id, sessionId, req.actorUserId);
  }

  @RequirePermission('pos:operate')
  @Post('pos/held-carts/:id/discard')
  discard(@Req() req: PosRequest, @Param('id') id: string) {
    return this.accounting.discard(id, req.actorUserId);
  }

  @RequirePermission('pos:operate')
  @Get('pos/sessions/active')
  activeSession(@Req() req: PosRequest, @Query('registerCode') register: string) {
    return this.accounting.posSession({ register }, req.actorUserId);
  }

  @RequirePermission('pos:operate')
  @Get('pos/sessions/:id')
  session(@Req() req: PosRequest, @Param('id') id: string) {
    return this.accounting.posSession({ id }, req.actorUserId);
  }

  @RequirePermission('pos:operate')
  @Get('pos/returns')
  @ApiOperation({ summary: 'Lista devoluciones y anulaciones POS registradas' })
  listPosReturns(@Req() req: PosRequest, @Query('receiptNumber') receiptNumber?: string) {
    return this.accounting.listPosReturns(receiptNumber, req.actorRole);
  }

  @RequirePermission('pos:operate')
  @Post('pos/receipts/:number/return-preview')
  previewReturn(@Req() req: PosRequest, @Param('number') number: string, @Body() body: unknown) {
    return this.accounting.previewReturn(number, body, req.actorUserId, req.actorRole);
  }

  @RequirePermission('pos:operate')
  @Post('pos/receipts/:number/returns')
  @ApiOperation({ summary: 'Registra una devolución parcial o anulación total del saldo de un ticket POS' })
  createPosReturn(
    @Req() req: PosRequest,
    @Param('number') number: string,
    @Body() body: unknown,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.accounting.createPosReturn(number, body, req.actorUserId, req.actorRole, req.actorUserName, key);
  }

  @RequirePermission('pos:operate')
  @Get('pos/receipts/:number')
  receipt(@Req() req: PosRequest, @Param('number') number: string) {
    return this.accounting.posReceipt(number, req.actorUserId, req.actorRole);
  }

  @RequirePermission('pos:operate')
  @Post('pos/sessions/open')
  @ApiOperation({ summary: 'Abre una sesión de caja para el POS ligero' })
  openPosSession(@Req() req: PosRequest, @Body() body: unknown) {
    return this.accounting.openPosSession(body, req.actorUserId);
  }

  @RequirePermission('pos:operate')
  @Post('pos/checkout')
  @ApiOperation({ summary: 'Registra venta POS, contabiliza automáticamente y genera tickets 58mm/80mm' })
  posCheckout(
    @Req() req: PosRequest, @Body() body: unknown,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.accounting.posCheckout(body, req.actorUserId, key, req.actorRole, req.actorUserName);
  }

  @RequirePermission('pos:operate')
  @Post('pos/sessions/:id/close')
  @ApiOperation({ summary: 'Realiza arqueo y cierre de caja POS' })
  closePosSession(@Req() req: PosRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.accounting.closePosSession(id, body, req.actorUserId);
  }
}
