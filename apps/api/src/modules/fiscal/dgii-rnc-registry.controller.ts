import { Body, Controller, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { DgiiRncRegistryService } from './dgii-rnc-registry.service';

@ApiTags('fiscal-do')
@UseGuards(RbacGuard)
@Controller('v1/fiscal/rnc')
export class DgiiRncRegistryController {
  constructor(
    @Inject(DgiiRncRegistryService)
    private readonly registry: DgiiRncRegistryService,
  ) {}

  @Get('stats')
  @RequirePermission('customers:read')
  @ApiOperation({ summary: 'Retorna cuántos contribuyentes están cargados en el padrón DGII local' })
  stats() {
    return this.registry.getStats();
  }

  @Get()
  @RequirePermission('customers:read')
  @ApiOperation({ summary: 'Busca contribuyentes por razón social en el padrón DGII local' })
  search(@Query('q') q: string) {
    return this.registry.searchByName(q ?? '');
  }

  @Get(':rnc')
  @RequirePermission('customers:read')
  @ApiOperation({ summary: 'Consulta un contribuyente por RNC (9) o Cédula (11) en el padrón DGII local' })
  lookup(@Param('rnc') rnc: string) {
    return this.registry.lookupByTaxId(rnc);
  }

  @Post('import')
  @RequirePermission('fiscal:configure')
  @ApiOperation({ summary: 'Importa el padrón diario DGII en formato TXT (|) o CSV' })
  importRegistry(@Body() body: unknown) {
    return this.registry.importContent(body);
  }
}
