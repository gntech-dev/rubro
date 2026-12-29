import { describe, expect, it } from 'vitest';
import { createRubroRepositories, type RubroDatabase } from '../src/index.js';

describe('@rubro/database repositories factory', () => {
  it('exposes typed repository methods for all core ERP entities', () => {
    const fakeDb = {} as RubroDatabase;
    const repos = createRubroRepositories(fakeDb);

    expect(typeof repos.companies.findById).toBe('function');
    expect(typeof repos.companies.findByTaxId).toBe('function');
    expect(typeof repos.companies.create).toBe('function');
    expect(typeof repos.customers.listByCompany).toBe('function');
    expect(typeof repos.customers.findById).toBe('function');
    expect(typeof repos.customers.create).toBe('function');
    expect(typeof repos.items.listByCompany).toBe('function');
    expect(typeof repos.items.create).toBe('function');
    expect(typeof repos.suppliers.listByCompany).toBe('function');
    expect(typeof repos.suppliers.create).toBe('function');
    expect(typeof repos.employees.listByCompany).toBe('function');
    expect(typeof repos.employees.create).toBe('function');
    expect(typeof repos.chartOfAccounts.listByCompany).toBe('function');
    expect(typeof repos.chartOfAccounts.create).toBe('function');
    expect(typeof repos.auditLogs.append).toBe('function');
    expect(typeof repos.auditLogs.listByCompany).toBe('function');
  });
});
