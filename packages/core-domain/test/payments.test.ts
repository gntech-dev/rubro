import { describe, expect, it } from 'vitest';
import {
  computeAgingReport,
  computeExchangeDifference,
  matchBankStatementLines,
  parseBankStatementCsv,
  parseBankStatementOfx,
} from '../src/index.js';

describe('@rubro/core-domain payments & treasury', () => {
  it('classifies open balances across all five aging buckets and ignores zero/negative', () => {
    const asOf = new Date('2026-06-30T00:00:00Z');
    const report = computeAgingReport(
      [
        {
          documentId: 'doc-current',
          documentNumber: 'E310000000001',
          counterpartyId: 'c1',
          issueDate: new Date('2026-06-15T00:00:00Z'),
          dueDate: new Date('2026-07-15T00:00:00Z'),
          openBalanceDop: '1000.00',
        },
        {
          documentId: 'doc-1-30',
          documentNumber: 'E310000000002',
          counterpartyId: 'c1',
          issueDate: new Date('2026-05-15T00:00:00Z'),
          dueDate: new Date('2026-06-10T00:00:00Z'),
          openBalanceDop: '2000.00',
        },
        {
          documentId: 'doc-31-60',
          documentNumber: 'E310000000003',
          counterpartyId: 'c2',
          issueDate: new Date('2026-04-15T00:00:00Z'),
          dueDate: new Date('2026-05-15T00:00:00Z'),
          openBalanceDop: '3000.00',
        },
        {
          documentId: 'doc-61-90',
          documentNumber: 'E310000000004',
          counterpartyId: 'c2',
          issueDate: new Date('2026-03-01T00:00:00Z'),
          dueDate: new Date('2026-04-15T00:00:00Z'),
          openBalanceDop: '4000.00',
        },
        {
          documentId: 'doc-over-90',
          documentNumber: 'E310000000005',
          counterpartyId: 'c3',
          issueDate: new Date('2026-01-01T00:00:00Z'),
          dueDate: new Date('2026-02-01T00:00:00Z'),
          openBalanceDop: '5000.00',
        },
        {
          documentId: 'doc-paid',
          documentNumber: 'E310000000006',
          counterpartyId: 'c3',
          issueDate: new Date('2026-01-01T00:00:00Z'),
          dueDate: new Date('2026-02-01T00:00:00Z'),
          openBalanceDop: '0.00',
        },
      ],
      asOf,
    );

    expect(report.items).toHaveLength(5);
    expect(report.buckets.CURRENT).toBe('1000.0000');
    expect(report.buckets.DAYS_1_30).toBe('2000.0000');
    expect(report.buckets.DAYS_31_60).toBe('3000.0000');
    expect(report.buckets.DAYS_61_90).toBe('4000.0000');
    expect(report.buckets.OVER_90).toBe('5000.0000');
    expect(report.totalOpenDop).toBe('15000.0000');
  });

  it('computes FX gain/loss for incoming AR and outgoing AP in USD', () => {
    const arGain = computeExchangeDifference({
      direction: 'INCOMING',
      currency: 'USD',
      foreignAmount: '100.00',
      invoiceExchangeRate: '60.00',
      paymentExchangeRate: '61.50',
    });
    expect(arGain).toEqual({
      baseInvoiceAmount: '6000.0000',
      basePaymentAmount: '6150.0000',
      fxDifferenceDop: '150.0000',
      classification: 'FX_GAIN',
    });

    const apLoss = computeExchangeDifference({
      direction: 'OUTGOING',
      currency: 'USD',
      foreignAmount: '100.00',
      invoiceExchangeRate: '60.00',
      paymentExchangeRate: '61.25',
    });
    expect(apLoss).toEqual({
      baseInvoiceAmount: '6000.0000',
      basePaymentAmount: '6125.0000',
      fxDifferenceDop: '-125.0000',
      classification: 'FX_LOSS',
    });

    const dopFlat = computeExchangeDifference({
      direction: 'INCOMING',
      currency: 'DOP',
      foreignAmount: '5000.00',
      invoiceExchangeRate: '60.00',
      paymentExchangeRate: '62.00',
    });
    expect(dopFlat.classification).toBe('NONE');
    expect(dopFlat.fxDifferenceDop).toBe('0.0000');
  });

  it('parses CSV and OFX bank statements and reconciles 1-to-1', () => {
    const csv = [
      'fecha,referencia,descripcion,monto',
      '2026-06-10,ACH-1001,Cobro Cliente A,11800.00',
      '2026-06-11,LBTR-2002,"Pago Proveedor, SRL",-5900.00',
      '2026-06-12,FEE-99,Comision bancaria,-250.00',
    ].join('\n');

    const csvLines = parseBankStatementCsv(csv);
    expect(csvLines).toHaveLength(3);
    expect(csvLines[1]?.description).toBe('Pago Proveedor, SRL');

    const ofx = `
      <OFX>
        <BANKMSGSRSV1>
          <STMTTRNRS>
            <STMTRS>
              <BANKTRANLIST>
                <STMTTRN>
                  <TRNTYPE>CREDIT</TRNTYPE>
                  <DTPOSTED>20260610120000</DTPOSTED>
                  <TRNAMT>11800.00</TRNAMT>
                  <FITID>FIT-001</FITID>
                  <REFNUM>ACH-1001</REFNUM>
                  <NAME>Cobro Cliente A</NAME>
                </STMTTRN>
              </BANKTRANLIST>
            </STMTRS>
          </STMTTRNRS>
        </BANKMSGSRSV1>
      </OFX>
    `;
    const ofxLines = parseBankStatementOfx(ofx);
    expect(ofxLines).toHaveLength(1);
    expect(ofxLines[0]).toMatchObject({
      externalId: 'FIT-001',
      transactionDate: '2026-06-10',
      reference: 'ACH-1001',
      amount: '11800.0000',
    });

    const recon = matchBankStatementLines(csvLines, [
      {
        paymentId: 'pay-1',
        paymentDate: '2026-06-10',
        reference: 'ACH-1001',
        signedAmount: '11800.00',
      },
      {
        paymentId: 'pay-2',
        paymentDate: '2026-06-12',
        reference: 'LBTR-2002',
        signedAmount: '-5900.00',
      },
    ]);

    expect(recon.matched).toHaveLength(2);
    expect(recon.matched[0]?.referenceMatched).toBe(true);
    expect(recon.unmatchedStatementLines).toHaveLength(1);
    expect(recon.unmatchedLedgerEntries).toHaveLength(0);
    expect(recon.matchedTotal).toBe('5900.0000');
    expect(recon.unmatchedStatementTotal).toBe('-250.0000');
  });
});
