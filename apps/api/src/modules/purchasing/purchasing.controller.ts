import { Body, Controller, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { PurchasingService } from './purchasing.service';

@ApiTags('purchasing')
@UseGuards(RbacGuard)
@RequirePermission('purchasing:read')
@Controller('v1/purchasing')
export class PurchasingController {
  constructor(@Inject(PurchasingService) private readonly purchasingService: PurchasingService) {}

  @Post('orders')
  @ApiOperation({ summary: 'Crea una Orden de Compra (OC) en estado PENDING_APPROVAL' })
  createPo(@Body() body: unknown) {
    return this.purchasingService.createPurchaseOrder(body);
  }

  @Get('orders')
  @ApiOperation({ summary: 'Lista las Órdenes de Compra' })
  listPos(@Query('companyId') companyId?: string) {
    return this.purchasingService.listPurchaseOrders(companyId);
  }

  @Get('orders/:id')
  @ApiOperation({ summary: 'Obtiene una Orden de Compra por ID' })
  getPo(@Param('id') id: string) {
    return this.purchasingService.getPurchaseOrderById(id);
  }

  @Post('orders/:id/approve')
  @ApiOperation({ summary: 'Aprueba una Orden de Compra para permitir recepción' })
  approvePo(@Param('id') id: string) {
    return this.purchasingService.approvePurchaseOrder(id);
  }

  @Post('orders/:id/receive')
  @ApiOperation({ summary: 'Registra recepción parcial o total alimentando el Kárdex y lotes' })
  receiveGoods(@Param('id') id: string, @Body() body: unknown) {
    return this.purchasingService.receiveGoods(id, body);
  }

  @Post('bills')
  @ApiOperation({ summary: 'Registra factura de proveedor con retenciones RD y cotejo de 3 vías' })
  createBill(@Body() body: unknown) {
    return this.purchasingService.createSupplierBill(body);
  }

  @Get('bills')
  @ApiOperation({ summary: 'Lista facturas de proveedores' })
  listBills(@Query('companyId') companyId?: string) {
    return this.purchasingService.listSupplierBills(companyId);
  }
}
