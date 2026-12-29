import { Body, Controller, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { FiscalComplianceService } from './fiscal-compliance.service';

@ApiTags('fiscal-do')
@Controller('v1/fiscal')
export class FiscalComplianceController {
  constructor(
    @Inject(FiscalComplianceService)
    private readonly fiscalCompliance: FiscalComplianceService,
  ) {}

  @Post('certificates')
  @ApiOperation({ summary: 'Carga y cifra con AES-256-GCM un certificado digital (.p12/.pfx)' })
  uploadCertificate(@Body() body: unknown) {
    return this.fiscalCompliance.uploadCertificate(body);
  }

  @Get('certificates')
  @ApiOperation({ summary: 'Lista metadatos públicos de certificados (nunca expone claves)' })
  listCertificates(@Query('companyId') companyId?: string) {
    return this.fiscalCompliance.listCertificates(companyId);
  }

  @Post('sequences')
  @ApiOperation({ summary: 'Registra manualmente un rango de secuencias fiscales e-CF (E) o NCF (B)' })
  createSequence(@Body() body: unknown) {
    return this.fiscalCompliance.createSequence(body);
  }

  @Get('sequences')
  @ApiOperation({ summary: 'Lista las secuencias fiscales registradas con disponibilidad y alertas' })
  listSequences(@Query('companyId') companyId?: string) {
    return this.fiscalCompliance.listSequences(companyId);
  }

  @Patch('sequences/:id')
  @ApiOperation({ summary: 'Actualiza tope, vencimiento, estado o umbral de alerta de un rango NCF/e-CF' })
  updateSequence(@Param('id') id: string, @Body() body: unknown) {
    return this.fiscalCompliance.updateSequence(id, body);
  }

  @Post('sequences/:id/allocate')
  @ApiOperation({ summary: 'Asigna el siguiente número secuencial de una secuencia fiscal' })
  allocate(@Param('id') id: string) {
    return this.fiscalCompliance.allocateNextById(id);
  }
}
