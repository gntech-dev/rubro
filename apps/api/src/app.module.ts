import { Module } from '@nestjs/common';
import { FiscalToolsModule } from './modules/fiscal/fiscal-tools.module';
import { HealthModule } from './modules/health/health.module';
import { IdentityModule } from './modules/identity/identity.module';

@Module({
  imports: [HealthModule, IdentityModule, FiscalToolsModule],
})
export class AppModule {}
