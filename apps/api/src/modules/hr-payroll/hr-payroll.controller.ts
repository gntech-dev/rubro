import { Body, Controller, Get, Header, Inject, Param, Patch, Post, Query, StreamableFile, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/rbac.decorator';
import { RbacGuard } from '../identity/rbac.guard';
import { HrPayrollService } from './hr-payroll.service';

@ApiTags('hr-payroll')
@UseGuards(RbacGuard)
@RequirePermission('hr:read')
@Controller('v1/hr')
export class HrPayrollController {
  constructor(
    @Inject(HrPayrollService)
    private readonly hrPayroll: HrPayrollService,
  ) {}

  @RequirePermission('hr:write')
  @Post('employees')
  @ApiOperation({ summary: 'Registra un empleado con validación de Cédula (JCE) y evento DGT-4' })
  createEmployee(@Body() body: unknown) {
    return this.hrPayroll.createEmployee(body);
  }

  @Get('employees')
  @ApiOperation({ summary: 'Lista el expediente de empleados por empresa' })
  listEmployees(@Query('companyId') companyId?: string) {
    return this.hrPayroll.listEmployees(companyId);
  }

  @RequirePermission('hr:write')
  @Patch('employees/:id')
  @ApiOperation({ summary: 'Actualiza datos/salario/salida del empleado y registra evento DGT-4' })
  updateEmployee(@Param('id') id: string, @Body() body: unknown) {
    return this.hrPayroll.updateEmployee(id, body);
  }

  @RequirePermission('hr:write')
  @Post('novelties')
  @ApiOperation({ summary: 'Registra una novedad de nómina (horas extras, bono, préstamo, etc.)' })
  addNovelty(@Body() body: unknown) {
    return this.hrPayroll.addNovelty(body);
  }

  @RequirePermission('payroll:run')
  @Post('payroll-runs')
  @ApiOperation({ summary: 'Ejecuta corrida de nómina quincenal o mensual con TSS, INFOTEP e ISR' })
  runPayroll(@Body() body: unknown) {
    return this.hrPayroll.runPayroll(body);
  }

  @Get('payroll-runs')
  @ApiOperation({ summary: 'Lista corridas de nómina' })
  listRuns(@Query('companyId') companyId?: string) {
    return this.hrPayroll.listPayrollRuns(companyId);
  }

  @Get('payroll-runs/:id')
  @ApiOperation({ summary: 'Consulta el detalle completo de una corrida de nómina' })
  getRun(@Param('id') id: string) {
    return this.hrPayroll.getPayrollRun(id);
  }

  @Get('payroll-runs/:id/payslips/:employeeId/pdf')
  @Header('Content-Type', 'application/pdf')
  @ApiOperation({ summary: 'Descarga recibo de pago de nómina RD en PDF' })
  async getPayslipPdf(@Param('id') id: string, @Param('employeeId') employeeId: string) {
    const buffer = await this.hrPayroll.renderPayslipPdf(id, employeeId);
    return new StreamableFile(buffer);
  }

  @Get('payroll-runs/:id/ach')
  @ApiOperation({ summary: 'Exporta dispersión bancaria ACH en CSV' })
  exportAch(@Param('id') id: string, @Query('companyTaxId') companyTaxId?: string) {
    return this.hrPayroll.exportAchDisbursement(id, companyTaxId);
  }

  @Get('payroll-runs/:id/suir-plus')
  @ApiOperation({ summary: 'Exporta archivo SUIR+ (AM/NM) para la TSS' })
  exportSuirPlus(
    @Param('id') id: string,
    @Query('fileType') fileType: 'AM' | 'NM' = 'AM',
    @Query('companyTaxId') companyTaxId?: string,
  ) {
    return this.hrPayroll.exportSuirPlus(id, fileType, companyTaxId);
  }

  @Get('reports/dgt3')
  @ApiOperation({ summary: 'Exporta plantilla DGT-3 (Planilla de Personal Fijo, SIRLA)' })
  exportDgt3(
    @Query('companyId') companyId: string,
    @Query('year') year: string,
    @Query('companyTaxId') companyTaxId?: string,
  ) {
    return this.hrPayroll.exportDgt3(companyId, Number(year) || 2026, companyTaxId);
  }

  @Get('reports/dgt4')
  @ApiOperation({ summary: 'Exporta plantilla DGT-4 (Cambios en el Personal, SIRLA)' })
  exportDgt4(
    @Query('companyId') companyId: string,
    @Query('period') period: string,
    @Query('companyTaxId') companyTaxId?: string,
  ) {
    return this.hrPayroll.exportDgt4(companyId, period, companyTaxId);
  }

  @Post('calculators/christmas-bonus')
  @ApiOperation({ summary: 'Calculadora de Regalía Pascual (Salario de Navidad, Art. 219)' })
  calcChristmasBonus(@Body() body: unknown) {
    return this.hrPayroll.calcChristmasBonus(body);
  }

  @Post('calculators/vacation')
  @ApiOperation({ summary: 'Calculadora de Vacaciones (Art. 177 Código de Trabajo)' })
  calcVacation(@Body() body: unknown) {
    return this.hrPayroll.calcVacation(body);
  }

  @Post('calculators/profit-sharing')
  @ApiOperation({ summary: 'Calculadora de Bonificación anual (Art. 223 + 0.50% INFOTEP)' })
  calcProfitSharing(@Body() body: unknown) {
    return this.hrPayroll.calcProfitSharing(body);
  }

  @Post('calculators/severance')
  @ApiOperation({ summary: 'Calculadora de Prestaciones Laborales (Preaviso Art. 76 + Cesantía Art. 80)' })
  calcSeverance(@Body() body: unknown) {
    return this.hrPayroll.calcSeverance(body);
  }
}
