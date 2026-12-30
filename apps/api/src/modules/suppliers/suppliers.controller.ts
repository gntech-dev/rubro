import { Body, Controller, Get, Inject, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { SuppliersService } from './suppliers.service';

@ApiTags('suppliers')
@UseGuards(RbacGuard)
@Controller('v1/suppliers')
export class SuppliersController {
  constructor(@Inject(SuppliersService) private readonly suppliersService: SuppliersService) {}

  @Post()
  @RequirePermission('suppliers:write')
  @ApiOperation({ summary: 'Registra un proveedor formal, informal o del exterior' })
  create(@Body() body: unknown) {
    return this.suppliersService.create(body);
  }

  @Get()
  @RequirePermission('suppliers:read')
  @ApiOperation({ summary: 'Lista los proveedores registrados' })
  list(@Query('companyId') companyId?: string) {
    return this.suppliersService.list(companyId);
  }

  @Get(':id')
  @RequirePermission('suppliers:read')
  @ApiOperation({ summary: 'Obtiene un proveedor por ID' })
  getById(@Param('id') id: string) {
    return this.suppliersService.getById(id);
  }

  @Patch(':id')
  @RequirePermission('suppliers:write')
  @ApiOperation({ summary: 'Actualiza datos o retenciones por defecto de un proveedor' })
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.suppliersService.update(id, body);
  }
}
