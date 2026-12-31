import { Body, Controller, Get, Inject, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { InventoryService } from './inventory.service';

@ApiTags('inventory')
@UseGuards(RbacGuard)
@RequirePermission('inventory:read')
@Controller('v1/inventory')
export class InventoryController {
  constructor(@Inject(InventoryService) private readonly inventoryService: InventoryService) {}

  @RequirePermission('inventory:write')
  @Post('warehouses')
  @ApiOperation({ summary: 'Crea un almacén asociado a una sucursal' })
  createWarehouse(@Body() body: unknown) {
    return this.inventoryService.createWarehouse(body);
  }

  @Get('warehouses')
  @ApiOperation({ summary: 'Lista los almacenes disponibles' })
  listWarehouses(@Query('companyId') companyId?: string) {
    return this.inventoryService.listWarehouses(companyId);
  }

  @Get('balances')
  @ApiOperation({ summary: 'Consulta existencias actuales y costo promedio por almacén' })
  listBalances(
    @Query('companyId') companyId?: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('itemId') itemId?: string,
  ) {
    return this.inventoryService.listBalances({ companyId, warehouseId, itemId });
  }

  @Get('alerts/low-stock')
  @ApiOperation({ summary: 'Obtiene artículos en o por debajo del stock mínimo' })
  lowStockAlerts(@Query('companyId') companyId?: string) {
    return this.inventoryService.getLowStockAlerts(companyId);
  }

  @Get('kardex')
  @ApiOperation({ summary: 'Consulta el historial inmutable (Kárdex) de movimientos' })
  getKardex(@Query('warehouseId') warehouseId?: string, @Query('itemId') itemId?: string) {
    return this.inventoryService.getKardex({ warehouseId, itemId });
  }

  @RequirePermission('inventory:write')
  @Patch('min-stock')
  @ApiOperation({ summary: 'Configura el nivel de stock mínimo por artículo y almacén' })
  setMinStock(@Body() body: unknown) {
    return this.inventoryService.setMinStock(body);
  }

  @RequirePermission('inventory:write')
  @Post('adjustments')
  @ApiOperation({ summary: 'Registra un ajuste de inventario justificado en el Kárdex' })
  adjust(@Body() body: unknown) {
    return this.inventoryService.adjustStock(body);
  }

  @RequirePermission('inventory:write')
  @Post('transfers')
  @ApiOperation({ summary: 'Transfiere existencias entre dos almacenes' })
  transfer(@Body() body: unknown, @Req() req: { actorUserId?: string }) {
    return this.inventoryService.transferStock(body, req.actorUserId);
  }
}
