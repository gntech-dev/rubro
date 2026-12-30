import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { AccountingService } from '../src/modules/accounting/accounting.service.js';

function createServiceWithPosRepo(posOverrides: Record<string, unknown> = {}) {
  const defaultReceipt = {
    id: 'rec-1',
    companyId: 'comp-1',
    sessionId: 'sess-1',
    receiptNumber: 'POS-000001',
    paymentMethod: 'MIXED',
    subtotal: '10.0000',
    taxTotal: '1.7900',
    grandTotal: '11.7900',
    changeAmount: '0.0000',
    items: [
      {
        itemId: 'item-1',
        sku: 'SKU-1',
        name: 'Producto prueba',
        quantity: '3',
        lineTotal: '10.00',
        lineTax: '1.79',
        discountAmount: '0.02',
      },
    ],
    payments: [
      { method: 'CASH' as const, amount: '5.0000' },
      { method: 'CARD' as const, amount: '6.7900' },
    ],
    returnedByLine: { 0: 1 },
    returns: [],
    ticket58mm: '',
    ticket80mm: '',
  };

  const posRepo = {
    receipt: vi.fn().mockResolvedValue(defaultReceipt),
    listReturns: vi.fn().mockResolvedValue([]),
    createReturn: vi.fn().mockResolvedValue({
      id: 'ret-1',
      returnNumber: 'DEV-000001',
      returnType: 'PARTIAL',
      grandTotal: '3.9300',
      idempotentReplay: false,
    }),
    ...posOverrides,
  };

  const database = {
    resolveCompanyId: vi.fn().mockResolvedValue('comp-1'),
    repositories: {
      pos: posRepo,
      companies: {
        list: vi.fn().mockResolvedValue([{ id: 'comp-1' }]),
        get: vi.fn().mockResolvedValue({ id: 'comp-1' }),
      },
    },
  };

  const service = new AccountingService({} as never, {} as never, database as never);
  return { service, posRepo };
}

describe('POS-06 transactional returns & voids', () => {
  it('denies CASHIER from previewing or registering returns', async () => {
    const { service } = createServiceWithPosRepo();
    await expect(
      service.previewReturn('POS-000001', { lineIndex: 0, quantity: 1 }, 'u-cash', 'CASHIER'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.createPosReturn(
        'POS-000001',
        { returnType: 'PARTIAL', reason: 'Producto dañado', lines: [{ lineIndex: 0, quantity: 1 }] },
        'u-cash',
        'CASHIER',
        'Cajero',
        'key-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires a reason with at least 3 characters', async () => {
    const { service } = createServiceWithPosRepo();
    await expect(
      service.createPosReturn(
        'POS-000001',
        { returnType: 'PARTIAL', reason: 'no', lines: [{ lineIndex: 0, quantity: 1 }] },
        'u-admin',
        'ADMIN',
        'Admin',
        'key-2',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('subtracts prior returns in previewReturn and rejects exceeding balance', async () => {
    const { service } = createServiceWithPosRepo();
    const preview = await service.previewReturn(
      'POS-000001',
      { lineIndex: 0, quantity: 1 },
      'u-admin',
      'ADMIN',
    );
    expect(preview).toMatchObject({
      alreadyReturned: 1,
      remainingQuantity: 1,
      subtotal: '3.34',
      taxTotal: '0.59',
      grandTotal: '3.93',
      discount: '0.00',
    });

    await expect(
      service.previewReturn('POS-000001', { lineIndex: 0, quantity: 3 }, 'u-admin', 'ADMIN'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('forwards authorized partial return with idempotency key and hash', async () => {
    const { service, posRepo } = createServiceWithPosRepo();
    const result = await service.createPosReturn(
      'POS-000001',
      {
        returnType: 'PARTIAL',
        reason: 'Empaque abierto',
        lines: [{ lineIndex: 0, quantity: 1 }],
        refundSessionId: 'sess-open',
      },
      'u-owner',
      'OWNER',
      'Propietario',
      'idem-ret-1',
    );
    expect(result).toMatchObject({ returnNumber: 'DEV-000001' });
    expect(posRepo.createReturn).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'comp-1',
        receiptNumber: 'POS-000001',
        returnType: 'PARTIAL',
        reason: 'Empaque abierto',
        refundSessionId: 'sess-open',
        authorizedBy: 'u-owner',
        authorizedByName: 'Propietario',
        requestKey: 'idem-ret-1',
        requestHash: expect.any(String),
      }),
    );
  });

  it('maps conflict, alreadyReturned, and exceedsBalance outcomes to HTTP errors', async () => {
    const { service: conflictSvc } = createServiceWithPosRepo({
      createReturn: vi.fn().mockResolvedValue('conflict'),
    });
    await expect(
      conflictSvc.createPosReturn(
        'POS-000001',
        { returnType: 'VOID', reason: 'Error de cobro' },
        'u-admin',
        'ADMIN',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    const { service: alreadySvc } = createServiceWithPosRepo({
      createReturn: vi.fn().mockResolvedValue('alreadyReturned'),
    });
    await expect(
      alreadySvc.createPosReturn(
        'POS-000001',
        { returnType: 'VOID', reason: 'Anulación duplicada' },
        'u-admin',
        'ADMIN',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    const { service: exceedsSvc } = createServiceWithPosRepo({
      createReturn: vi.fn().mockResolvedValue('exceedsBalance'),
    });
    await expect(
      exceedsSvc.createPosReturn(
        'POS-000001',
        { returnType: 'PARTIAL', reason: 'Cantidad excesiva', lines: [{ lineIndex: 0, quantity: 5 }] },
        'u-admin',
        'ADMIN',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
