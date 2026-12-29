import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DEFAULT_TIMEZONE } from '@rubro/shared';
import { DatabaseService } from '../database/database.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Verifica estado operativo de Rubro API y conectividad de base de datos' })
  async check() {
    const database = await this.database.checkConnection();
    return {
      status: 'ok',
      version: '0.1.0',
      service: 'rubro-api',
      country: 'DO',
      timezone: DEFAULT_TIMEZONE,
      database,
      timestamp: new Date().toISOString(),
    };
  }
}
