import { Module } from '@nestjs/common';
import { FiscalComplianceController } from './fiscal-compliance.controller';
import { FiscalComplianceService } from './fiscal-compliance.service';
import { FiscalReportsController } from './fiscal-reports.controller';
import { FiscalReportsService } from './fiscal-reports.service';
import { FiscalToolsController } from './fiscal-tools.controller';

@Module({
  controllers: [FiscalToolsController, FiscalComplianceController, FiscalReportsController],
  providers: [FiscalComplianceService, FiscalReportsService],
  exports: [FiscalComplianceService, FiscalReportsService],
})
export class FiscalToolsModule {}
