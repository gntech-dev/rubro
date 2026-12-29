import { Body, Controller, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SuppliersService } from './suppliers.service';

@ApiTags('suppliers')
@Controller('v1/suppliers')
export class SuppliersController {
  constructor(@Inject(SuppliersService) private readonly suppliersService: SuppliersService) {}

  @Post()
  @ApiOperation({ summary: 'Registra un proveedor formal, informal o del exterior' })
  create(@Body() body: unknown) {
    return this.suppliersService.create(body);
  }

  @Get()
  @ApiOperation({ summary: 'Lista los proveedores registrados' })
  list(@Query('companyId') companyId?: string) {
    return this.suppliersService.list(companyId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un proveedor por ID' })
  getById(@Param('id') id: string) {
    return this.suppliersService.getById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza datos o retenciones por defecto de un proveedor' })
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.suppliersService.update(id, body);
  }
}
