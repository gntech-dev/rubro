import { describe, expect, it, vi } from 'vitest';
import { FiscalReportsService } from '../src/modules/fiscal/fiscal-reports.service.js';

describe('DGII 606/607/608 PostgreSQL backing', () => {
  function buildService() {
    const phase1Store = { invoices: new Map() };
    const phase2Store = {
      suppliers: new Map(),
      readBills: vi.fn().mockResolvedValue([
        {
          bill: {
            status: 'APPROVED_FOR_PAYMENT',
            issueDate: '2026-12-10',
            vendorFiscalSequence: 'B0100000001',
            subtotal: '1000.00',
            taxTotal: '180.00',
            itbisRetained: '0.00',
            isrRetained: '0.00',
          },
          supplier: { taxId: '101001577' },
        },
      ]),
    };
    const phase3Store = {
      specialFiscalDocs: new Map(),
      fiscalVoids: new Map(),
      foreignPayments: new Map(),
    };
    const fiscalCompliance = {};
    const database = {
      resolveCompanyId: vi.fn().mockResolvedValue('comp-uuid-1'),
      repositories: {
        companies: {
          findById: vi.fn().mockResolvedValue({ id: 'comp-uuid-1', taxId: '132456789' }),
        },
        customers: {
          listByCompany: vi.fn().mockResolvedValue([{ id: 'cust-1', taxId: '101001577' }]),
        },
        invoices: {
          listByCompany: vi.fn().mockResolvedValue([
            {
              id: 'inv-1',
              companyId: 'comp-uuid-1',
              customerId: 'cust-1',
              eNcf: 'B0100000005',
              referenceENcf: null,
              issueDate: new Date('2026-12-15T14:00:00Z'),
              status: 'ACCEPTED',
              subtotal: '500.00',
              taxTotal: '90.00',
              documentType: 'B01',
              exchangeRate: '1',
              taxableBase18: '500.00',
              taxableBase16: '0.00',
              exemptAmount: '0.00',
            },
            {
              id: 'inv-void',
              companyId: 'comp-uuid-1',
              customerId: null,
              eNcf: 'B0200000009',
              referenceENcf: null,
              issueDate: new Date('2026-12-20T12:00:00Z'),
              status: 'VOIDED',
              subtotal: '100.00',
              taxTotal: '18.00',
              documentType: 'B02',
              exchangeRate: '1',
              taxableBase18: '100.00',
              taxableBase16: '0.00',
              exemptAmount: '0.00',
            },
          ]),
        },
      },
    };

    const service = new FiscalReportsService(
      phase1Store as never,
      phase2Store as never,
      phase3Store as never,
      fiscalCompliance as never,
      database as never,
    );
    return { service, phase2Store, database };
  }

  it('generates 607 from persisted PostgreSQL invoices with buyer RNC and real company RNC', async () => {
    const { service } = buildService();
    const res = await service.getReport607('default-company', '202612');
    expect(res.recordCount).toBe(1);
    expect(res.headerLine).toContain('132456789');
    expect(res.txtContent).toContain('B0100000005');
    expect(res.txtContent).toContain('101001577');
    expect(res.totals.invoicedTotal).toBe('500.00');
  });

  it('generates 606 using resolved company UUID and real company RNC', async () => {
    const { service, phase2Store } = buildService();
    const res = await service.getReport606('default-company', '202612');
    expect(phase2Store.readBills).toHaveBeenCalledWith('comp-uuid-1');
    expect(res.recordCount).toBe(1);
    expect(res.headerLine).toContain('132456789');
    expect(res.txtContent).toContain('B0100000001');
  });

  it('includes VOIDED PostgreSQL invoices in 608', async () => {
    const { service } = buildService();
    const res = await service.getReport608('default-company', '202612');
    expect(res.recordCount).toBe(1);
    expect(res.txtContent).toContain('B0200000009');
  });
});
