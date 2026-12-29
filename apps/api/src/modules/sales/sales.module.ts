import { Module } from '@nestjs/common';
import { FiscalToolsModule } from '../fiscal/fiscal-tools.module';
import { InvoicePdfService } from './invoice-pdf.service';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

@Module({
  imports: [FiscalToolsModule],
  controllers: [SalesController],
  providers: [SalesService, InvoicePdfService],
  exports: [SalesService],
})
export class SalesModule {}
