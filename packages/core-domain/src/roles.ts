export type CompanyRole =
  | 'OWNER'
  | 'ADMIN'
  | 'ACCOUNTANT'
  | 'SALES'
  | 'WAREHOUSE'
  | 'HR'
  | 'CASHIER';

export type Permission =
  | 'company:manage'
  | 'users:manage'
  | 'audit:read'
  | 'customers:read'
  | 'customers:write'
  | 'suppliers:read'
  | 'suppliers:write'
  | 'inventory:read'
  | 'inventory:write'
  | 'purchasing:read'
  | 'purchasing:write'
  | 'purchasing:approve'
  | 'sales:read'
  | 'sales:write'
  | 'pos:operate'
  | 'payments:read'
  | 'payments:write'
  | 'hr:read'
  | 'hr:write'
  | 'payroll:run'
  | 'fiscal:read'
  | 'fiscal:emit'
  | 'fiscal:configure'
  | 'accounting:read'
  | 'accounting:write';

export const COMPANY_ROLES: readonly CompanyRole[] = [
  'OWNER',
  'ADMIN',
  'ACCOUNTANT',
  'SALES',
  'WAREHOUSE',
  'HR',
  'CASHIER',
] as const;

const ALL_PERMISSIONS: readonly Permission[] = [
  'company:manage',
  'users:manage',
  'audit:read',
  'customers:read',
  'customers:write',
  'suppliers:read',
  'suppliers:write',
  'inventory:read',
  'inventory:write',
  'purchasing:read',
  'purchasing:write',
  'purchasing:approve',
  'sales:read',
  'sales:write',
  'pos:operate',
  'payments:read',
  'payments:write',
  'hr:read',
  'hr:write',
  'payroll:run',
  'fiscal:read',
  'fiscal:emit',
  'fiscal:configure',
  'accounting:read',
  'accounting:write',
] as const;

export const ROLE_PERMISSIONS: Record<CompanyRole, readonly Permission[]> = {
  OWNER: ALL_PERMISSIONS,
  ADMIN: ALL_PERMISSIONS,
  ACCOUNTANT: [
    'audit:read',
    'customers:read',
    'suppliers:read',
    'inventory:read',
    'purchasing:read',
    'sales:read',
    'payments:read',
    'payments:write',
    'hr:read',
    'fiscal:read',
    'fiscal:emit',
    'accounting:read',
    'accounting:write',
  ],
  SALES: [
    'customers:read',
    'customers:write',
    'inventory:read',
    'sales:read',
    'sales:write',
    'payments:read',
    'fiscal:read',
    'fiscal:emit',
  ],
  WAREHOUSE: [
    'suppliers:read',
    'inventory:read',
    'inventory:write',
    'purchasing:read',
    'purchasing:write',
    'sales:read',
  ],
  HR: ['hr:read', 'hr:write', 'payroll:run', 'audit:read'],
  CASHIER: [
    'customers:read',
    'inventory:read',
    'sales:read',
    'sales:write',
    'pos:operate',
    'payments:read',
    'payments:write',
    'fiscal:read',
  ],
};

export function hasPermission(role: CompanyRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
