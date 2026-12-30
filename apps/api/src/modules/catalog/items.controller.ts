import { Body, Controller, Get, Inject, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { ItemsService } from './items.service';

@ApiTags('catalog')
@UseGuards(RbacGuard)
@Controller('v1/items')
export class ItemsController {
  constructor(@Inject(ItemsService) private readonly itemsService: ItemsService) {}

  @Post()
  @RequirePermission('inventory:write')
  @ApiOperation({ summary: 'Crea un producto o servicio en el catálogo' })
  create(@Body() body: unknown) {
    return this.itemsService.create(body);
  }

  @Get()
  @RequirePermission('inventory:read')
  @ApiOperation({ summary: 'Lista o filtra productos y servicios del catálogo por categoría comercial' })
  list(@Query('companyId') companyId?: string, @Query('category') category?: string) {
    return this.itemsService.list(companyId, category);
  }

  @Get(':id')
  @RequirePermission('inventory:read')
  @ApiOperation({ summary: 'Obtiene un producto o servicio por ID' })
  getById(@Param('id') id: string) {
    return this.itemsService.getById(id);
  }

  @Patch(':id')
  @RequirePermission('inventory:write')
  @ApiOperation({ summary: 'Actualiza precio, categoría ITBIS o datos de un artículo' })
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.itemsService.update(id, body);
  }
}
