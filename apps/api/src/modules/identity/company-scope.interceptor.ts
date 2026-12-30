import {
  type CallHandler, type ExecutionContext, ForbiddenException, Inject,
  Injectable, type NestInterceptor, NotFoundException,
} from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { Observable } from 'rxjs';
import { DatabaseService } from '../database/database.service';

type Scope = { companyId: string; branchId?: string };
type Input = Record<string, unknown>;
const routeResources = new Map([
  ['v1/items', 'items'], ['v1/customers', 'customers'], ['v1/suppliers', 'suppliers'],
  ['v1/hr/employees', 'employees'], ['v1/sales/quotes', 'quotes'],
  ['v1/sales/invoices', 'invoices'], ['v1/fiscal/invoices', 'invoices'],
  ['v1/fiscal/sequences', 'fiscalSequences'],
]);
const references = new Map([
  ['warehouseId', 'warehouses'], ['fromWarehouseId', 'warehouses'], ['toWarehouseId', 'warehouses'],
  ['branchId', 'branches'], ['customerId', 'customers'], ['supplierId', 'suppliers'],
  ['itemId', 'items'], ['employeeId', 'employees'], ['invoiceId', 'invoices'],
  ['treasuryAccountId', 'treasuryAccounts'], ['certificateId', 'digitalCertificates'],
]);

@Injectable()
export class CompanyScopeInterceptor implements NestInterceptor {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<{
      actorScope?: Scope; query: Input; body?: Input; params: Input; method: string;
    }>();
    const scope = req.actorScope;
    const repos = this.database.repositories;
    if (!scope || !repos) return next.handle();

    // Use Nest's route metadata, independent of URL encoding and query parameters.
    const controller = Reflect.getMetadata(PATH_METADATA, context.getClass());
    const handler = Reflect.getMetadata(PATH_METADATA, context.getHandler());
    const path = [controller, handler].join('/').replace(/\/+/g, '/').replace(/\/$/, '');
    const resource = routeResources.get(path.split('/:')[0]!);
    const ids = new Map<string, Set<string>>();
    const add = (key: string, id: unknown) => {
      if (typeof id !== 'string') throw new NotFoundException();
      if (!ids.has(key)) ids.set(key, new Set());
      ids.get(key)!.add(id);
    };
    if (resource && req.params.id) add(resource, req.params.id);
    if (scope.branchId) {
      // Company-wide reports, configuration and returns have no branch boundary.
      const sharedRead = req.method === 'GET' && (
        ['v1/items', 'v1/customers', 'v1/fiscal/sequences'].includes(path.split('/:')[0]!) ||
        path.startsWith('v1/fiscal/rnc') || path === 'v1/identity/pos-settings');
      const register = path.startsWith('v1/accounting/pos/') && !path.includes('return');
      if (!path.startsWith('v1/inventory/') && !register && !sharedRead) throw new ForbiddenException();
    }

    for (const input of [req.query, req.body, req.params]) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) continue;
      const company = input.companyId;
      if (company != null && company !== '' && company !== 'default-company' &&
          company !== scope.companyId) throw new ForbiddenException('Empresa no autorizada.');
      if (input === req.query || (input === req.body && !path.startsWith('v1/accounting/pos/')) ||
          Object.hasOwn(input, 'companyId')) input.companyId = scope.companyId;
      if (scope.branchId && input.branchId && input.branchId !== scope.branchId) throw new ForbiddenException();
      for (const [key, table] of references) {
        if (!input[key] || (key === 'branchId' && input[key] === 'main-branch' && !scope.branchId)) continue;
        // POS validates its own customer and line references inside the checkout transaction.
        if (path.startsWith('v1/accounting/pos/') && key === 'customerId') continue;
        add(table, input[key]);
      }
      if (Array.isArray(input.lines)) {
        for (const line of input.lines) if (line?.itemId) add('items', line.itemId);
      }
    }
    if (!(await repos.access.owns(scope.companyId, ids, scope.branchId))) throw new NotFoundException();
    // Bind at subscription time so concurrent requests never share an implicit company.
    return new Observable(subscriber => this.database.scope.run(scope, () => next.handle().subscribe(subscriber)));
  }
}
