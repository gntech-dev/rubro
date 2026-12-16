import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DEFAULT_TIMEZONE } from '@rubro/shared';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Verifica estado operativo de Rubro API' })
  check() {
    return {
      status: 'ok',
      service: 'rubro-api',
      country: 'DO',
      timezone: DEFAULT_TIMEZONE,
      timestamp: new Date().toISOString(),
    };
  }
}
