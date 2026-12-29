import { describe, expect, it } from 'vitest';
import {
  buildIr17DraftSummary,
  buildIt1DraftSummary,
  generateFormat606,
  generateFormat607,
  generateFormat608,
  generateFormat609,
} from '../src/index.js';

describe('@rubro/locale-do DGII reports & tax drafts', () => {
  it('generates pipe-delimited Format 606 with 23 columns and accurate totals', () => {
    const result = generateFormat606({
      companyTaxId: '130-12345-6',
      periodYYYYMM: '202606',
      records: [
        {
          supplierTaxId: '101-01010-1',
          expenseType: '02',
          ncf: 'E310000000010',
          invoiceDate: '2026-06-15',
          paymentDate: '2026-06-20',
          servicesAmount: '10000.00',
          goodsAmount: '0.00',
          itbisBilled: '1800.00',
          itbisRetained: '540.00',
          isrRetained: '1000.00',
          isrRetentionType: '02',
        },
        {
          supplierTaxId: '402-1234567-8',
          expenseType: '09',
          ncf: 'E410000000001',
          invoiceDate: '2026-06-18',
          goodsAmount: '5000.00',
          itbisBilled: '900.00',
          itbisRetained: '900.00',
        },
      ],
    });

    expect(result.headerLine).toBe('606|130123456|202606|2');
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0]?.split('|')).toHaveLength(23);
    expect(result.lines[0]).toContain('101010101|1|02|E310000000010');
    expect(result.lines[1]).toContain('40212345678|2|09|E410000000001');
    expect(result.totals.billedTotal).toBe('15000.00');
    expect(result.totals.itbisBilledTotal).toBe('2700.00');
    expect(result.totals.itbisRetainedTotal).toBe('1440.00');
    expect(result.totals.isrRetainedTotal).toBe('1000.00');
  });

  it('excludes e-CF (E*) by default in Format 607 unless overridden', () => {
    const records = [
      {
        customerTaxId: '101010101',
        ncf: 'E310000000001',
        invoiceDate: '2026-06-05',
        invoicedAmount: '1000.00',
        itbisBilled: '180.00',
      },
      {
        customerTaxId: '101010101',
        ncf: 'B0100000001',
        invoiceDate: '2026-06-06',
        invoicedAmount: '2500.00',
        itbisBilled: '450.00',
      },
    ];

    const defaultResult = generateFormat607({
      companyTaxId: '130123456',
      periodYYYYMM: '202606',
      records,
    });
    expect(defaultResult.recordCount).toBe(1);
    expect(defaultResult.excludedEcfCount).toBe(1);
    expect(defaultResult.headerLine).toBe('607|130123456|202606|1');
    expect(defaultResult.totals.invoicedTotal).toBe('2500.00');

    const overrideResult = generateFormat607({
      companyTaxId: '130123456',
      periodYYYYMM: '202606',
      records,
      includeEcfOverride: true,
    });
    expect(overrideResult.recordCount).toBe(2);
    expect(overrideResult.excludedEcfCount).toBe(0);
  });

  it('generates Format 608 and Format 609 TXT output', () => {
    const r608 = generateFormat608({
      companyTaxId: '130123456',
      periodYYYYMM: '202606',
      records: [
        {
          ncf: 'E310000000099',
          voidDate: '2026-06-12',
          voidReasonCode: '04',
        },
      ],
    });
    expect(r608.headerLine).toBe('608|130123456|202606|1');
    expect(r608.lines[0]).toBe('E310000000099|20260612|04');

    const r609 = generateFormat609({
      companyTaxId: '130123456',
      periodYYYYMM: '202606',
      records: [
        {
          beneficiaryName: 'Cloud Vendor LLC',
          countryIso3: 'USA',
          serviceType: 'Software SaaS',
          paymentDate: '2026-06-25',
          grossAmountDop: '60000.00',
          isrRetainedDop: '16200.00',
          e47Number: 'E470000000001',
        },
      ],
    });
    expect(r609.headerLine).toBe('609|130123456|202606|1');
    expect(r609.totals.isrRetainedDop).toBe('16200.00');
  });

  it('builds IT-1 and IR-17 draft summaries accurately', () => {
    const it1 = buildIt1DraftSummary({
      period: '202606',
      taxable18Dop: '100000.00',
      taxable16Dop: '10000.00',
      exemptOperationsDop: '5000.00',
      itbisCollectedDop: '19600.00',
      itbisPaidDeductibleDop: '5000.00',
      itbisRetainedFromThirdPartiesDop: '1440.00',
    });
    expect(it1.totalOperationsDop).toBe('115000.00');
    expect(it1.netItbisPayableDop).toBe('16040.00');
    expect(it1.creditCarryForwardDop).toBe('0.00');

    const it1Credit = buildIt1DraftSummary({
      period: '202606',
      taxable18Dop: '10000.00',
      taxable16Dop: '0.00',
      exemptOperationsDop: '0.00',
      itbisCollectedDop: '1800.00',
      itbisPaidDeductibleDop: '4000.00',
      itbisRetainedFromThirdPartiesDop: '0.00',
    });
    expect(it1Credit.netItbisPayableDop).toBe('0.00');
    expect(it1Credit.creditCarryForwardDop).toBe('2200.00');

    const ir17 = buildIr17DraftSummary({
      period: '202606',
      isrRetainedServices2PercentDop: '200.00',
      isrRetainedFees10PercentDop: '1000.00',
      isrRetainedForeign27PercentDop: '16200.00',
    });
    expect(ir17.totalIr17PayableDop).toBe('17400.00');
  });
});
