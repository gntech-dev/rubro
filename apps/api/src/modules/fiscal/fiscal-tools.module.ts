import { Module } from '@nestjs/common';
import { DgiiRncRegistryController } from './dgii-rnc-registry.controller';
import { DgiiRncRegistryService } from './dgii-rnc-registry.service';
import { EcfTransmissionService } from './ecf-transmission.service';
import { FiscalComplianceController } from './fiscal-compliance.controller';
import { FiscalComplianceService } from './fiscal-compliance.service';
import { FiscalReportsController } from './fiscal-reports.controller';
import { FiscalReportsService } from './fiscal-reports.service';
import { FiscalToolsController } from './fiscal-tools.controller';

@Module({
  controllers: [
    FiscalToolsController,
    FiscalComplianceController,
    FiscalReportsController,
    DgiiRncRegistryController,
  ],
  providers: [
    FiscalComplianceService,
    FiscalReportsService,
    DgiiRncRegistryService,
    EcfTransmissionService,
  ],
  exports: [
    FiscalComplianceService,
    FiscalReportsService,
    DgiiRncRegistryService,
    EcfTransmissionService,
  ],
})
export class FiscalToolsModule {}
