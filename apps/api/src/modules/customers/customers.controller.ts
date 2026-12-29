import { Body, Controller, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CustomersService } from './customers.service';

@ApiTags('customers')
@Controller('v1/customers')
export class CustomersController {
  constructor(@Inject(CustomersService) private readonly customersService: CustomersService) {}

  @Post()
  @ApiOperation({ summary: 'Crea un cliente validando RNC o Cédula dominicana' })
  create(@Body() body: unknown) {
    return this.customersService.create(body);
  }

  @Get()
  @ApiOperation({ summary: 'Lista los clientes registrados' })
  list(@Query('companyId') companyId?: string) {
    return this.customersService.list(companyId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un cliente por ID' })
  getById(@Param('id') id: string) {
    return this.customersService.getById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza datos fiscales o comerciales de un cliente' })
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.customersService.update(id, body);
  }
}
