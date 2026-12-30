import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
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

  @Get('sync-status')
  @RequirePermission('customers:read')
  @ApiOperation({ summary: 'Consulta el progreso de la sincronización remota del padrón DGII' })
  syncStatus() {
    return this.registry.getSyncStatus();
  }

  @Post('sync')
  @HttpCode(202)
  @RequirePermission('fiscal:configure')
  @ApiOperation({
    summary: 'Descarga e importa en segundo plano el padrón DGII (.zip, .txt o .csv) desde una URL',
  })
  sync(@Body() body: unknown) {
    return this.registry.startRemoteSync(body);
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
  @ApiOperation({ summary: 'Importa lotes o contenido TXT (|) / CSV del padrón diario DGII' })
  importRegistry(@Body() body: unknown) {
    return this.registry.importContent(body);
  }
}
