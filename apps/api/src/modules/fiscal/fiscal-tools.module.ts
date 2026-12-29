import { Module } from '@nestjs/common';
import { FiscalComplianceController } from './fiscal-compliance.controller';
import { FiscalComplianceService } from './fiscal-compliance.service';
import { FiscalToolsController } from './fiscal-tools.controller';

@Module({
  controllers: [FiscalToolsController, FiscalComplianceController],
  providers: [FiscalComplianceService],
  exports: [FiscalComplianceService],
})
export class FiscalToolsModule {}
