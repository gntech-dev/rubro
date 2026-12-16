import { BadRequestException, Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  DO_ECF_TYPES,
  DO_ISR_SCALES,
  DO_ITBIS_RATES,
  DO_NCF_TYPES,
  DO_TSS_RATES,
  DO_TSS_SMN_HISTORY,
  parseFiscalSequence,
  resolveEffectiveRecord,
  validateDominicanTaxId,
} from '@rubro/locale-do';
import { validateTaxIdRequestSchema } from '@rubro/shared';

@ApiTags('fiscal-do')
@Controller('v1/fiscal')
export class FiscalToolsController {
  @Post('validate-tax-id')
  @ApiOperation({ summary: 'Valida RNC (9 dígitos) o Cédula (11 dígitos) de República Dominicana' })
  validateTaxId(@Body() body: unknown) {
    const parsed = validateTaxIdRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Solicitud inválida',
        detail: 'Debe enviar un objeto JSON con la propiedad taxId.',
        issues: parsed.error.issues,
      });
    }

    return validateDominicanTaxId(parsed.data.taxId);
  }

  @Post('validate-sequence')
  @ApiOperation({ summary: 'Valida formato de secuencia fiscal DGII (e-CF o NCF serie B)' })
  validateSequence(@Body() body: { sequence?: string }) {
    if (!body?.sequence || typeof body.sequence !== 'string') {
      throw new BadRequestException('Debe indicar la secuencia fiscal en el campo sequence.');
    }
    return parseFiscalSequence(body.sequence);
  }

  @Get('parameters/do')
  @ApiOperation({ summary: 'Consulta parámetros tributarios y de TSS vigentes en República Dominicana' })
  getParameters(@Query('date') dateParam?: string) {
    const asOfDate = dateParam ? new Date(`${dateParam}T12:00:00Z`) : new Date();
    if (Number.isNaN(asOfDate.getTime())) {
      throw new BadRequestException('El parámetro date debe tener formato YYYY-MM-DD.');
    }

    return {
      countryCode: 'DO',
      asOfDate: asOfDate.toISOString().slice(0, 10),
      smn: resolveEffectiveRecord(DO_TSS_SMN_HISTORY, asOfDate),
      tssRates: resolveEffectiveRecord(DO_TSS_RATES, asOfDate),
      itbisRates: resolveEffectiveRecord(DO_ITBIS_RATES, asOfDate),
      isrScale: resolveEffectiveRecord(DO_ISR_SCALES, asOfDate),
      ecfTypes: DO_ECF_TYPES,
      ncfTypes: DO_NCF_TYPES,
    };
  }
}
