import { Body, Controller, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ItemsService } from './items.service';

@ApiTags('catalog')
@Controller('v1/items')
export class ItemsController {
  constructor(@Inject(ItemsService) private readonly itemsService: ItemsService) {}

  @Post()
  @ApiOperation({ summary: 'Crea un producto o servicio en el catálogo' })
  create(@Body() body: unknown) {
    return this.itemsService.create(body);
  }

  @Get()
  @ApiOperation({ summary: 'Lista productos y servicios del catálogo' })
  list(@Query('companyId') companyId?: string) {
    return this.itemsService.list(companyId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un producto o servicio por ID' })
  getById(@Param('id') id: string) {
    return this.itemsService.getById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza precio, categoría ITBIS o datos de un artículo' })
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.itemsService.update(id, body);
  }
}
