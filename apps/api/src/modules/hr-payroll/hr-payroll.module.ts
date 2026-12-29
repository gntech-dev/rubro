import { Module } from '@nestjs/common';
import { HrPayrollController } from './hr-payroll.controller';
import { HrPayrollService } from './hr-payroll.service';
import { PayslipPdfService } from './payslip-pdf.service';

@Module({
  controllers: [HrPayrollController],
  providers: [HrPayrollService, PayslipPdfService],
  exports: [HrPayrollService],
})
export class HrPayrollModule {}
