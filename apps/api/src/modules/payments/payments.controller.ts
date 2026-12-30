import { Body, Controller, Get, Inject, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@UseGuards(RbacGuard)
@RequirePermission('payments:read')
@Controller('v1/payments')
export class PaymentsController {
  constructor(
    @Inject(PaymentsService)
    private readonly payments: PaymentsService,
  ) {}

  @RequirePermission('payments:write')
  @Post('accounts')
  @ApiOperation({ summary: 'Crea una cuenta bancaria o caja chica' })
  createAccount(@Body() body: unknown) {
    return this.payments.createAccount(body);
  }

  @Get('accounts')
  @ApiOperation({ summary: 'Lista cuentas bancarias y cajas chicas' })
  listAccounts(@Query('companyId') companyId?: string) {
    return this.payments.listAccounts(companyId);
  }

  @RequirePermission('payments:write')
  @Post()
  @ApiOperation({
    summary: 'Registra un cobro o pago (abonos parciales, anticipos, DOP/USD y diferencial cambiario)',
  })
  recordPayment(@Body() body: unknown) {
    return this.payments.recordPayment(body);
  }

  @Get()
  @ApiOperation({ summary: 'Lista los pagos y cobros registrados' })
  listPayments(@Query('companyId') companyId?: string) {
    return this.payments.listPayments(companyId);
  }

  @Get('aging/receivables')
  @ApiOperation({ summary: 'Antigüedad de saldos (aging) de Cuentas por Cobrar (CxC)' })
  getReceivablesAging(@Query('companyId') companyId: string, @Query('asOf') asOf?: string) {
    return this.payments.getReceivablesAging(companyId, asOf);
  }

  @Get('aging/payables')
  @ApiOperation({ summary: 'Antigüedad de saldos (aging) de Cuentas por Pagar (CxP)' })
  getPayablesAging(@Query('companyId') companyId: string, @Query('asOf') asOf?: string) {
    return this.payments.getPayablesAging(companyId, asOf);
  }

  @RequirePermission('payments:write')
  @Post('reconciliation/import')
  @ApiOperation({ summary: 'Importa extracto CSV/OFX y concilia automáticamente contra tesorería' })
  importStatement(@Body() body: unknown) {
    return this.payments.importAndReconcileStatement(body);
  }

  @RequirePermission('payments:write')
  @Post('gateways/intent')
  @ApiOperation({ summary: 'Crea intención de pago con pasarela local (Azul o CardNET)' })
  createGatewayIntent(@Body() body: unknown) {
    return this.payments.createGatewayIntent(body);
  }
}
