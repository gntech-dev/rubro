import { Module } from '@nestjs/common';
import { AccountingModule } from './modules/accounting/accounting.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CustomersModule } from './modules/customers/customers.module';
import { DatabaseModule } from './modules/database/database.module';
import { FiscalToolsModule } from './modules/fiscal/fiscal-tools.module';
import { HealthModule } from './modules/health/health.module';
import { HrPayrollModule } from './modules/hr-payroll/hr-payroll.module';
import { IdentityModule } from './modules/identity/identity.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PurchasingModule } from './modules/purchasing/purchasing.module';
import { SalesModule } from './modules/sales/sales.module';
import { Phase1StoreModule } from './modules/store/phase1-store.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';

@Module({
  imports: [
    DatabaseModule,
    Phase1StoreModule,
    HealthModule,
    IdentityModule,
    FiscalToolsModule,
    CustomersModule,
    CatalogModule,
    SalesModule,
    InventoryModule,
    SuppliersModule,
    PurchasingModule,
    PaymentsModule,
    HrPayrollModule,
    AccountingModule,
  ],
})
export class AppModule {}
