import { Module } from '@nestjs/common';
import { FiscalToolsController } from './fiscal-tools.controller';

@Module({
  controllers: [FiscalToolsController],
})
export class FiscalToolsModule {}
