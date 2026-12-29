import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createSupplierSchema, updateSupplierSchema } from '@rubro/shared';
import { Phase2StoreService, type SupplierRecord } from '../store/phase2-store.service';

@Injectable()
export class SuppliersService {
  constructor(@Inject(Phase2StoreService) private readonly store: Phase2StoreService) {}

  create(payload: unknown): SupplierRecord {
    const parsed = createSupplierSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({ title: 'Datos de proveedor inválidos', issues: parsed.error.issues });
    }

    const data = parsed.data;
    if (data.taxIdNormalized) {
      for (const existing of this.store.suppliers.values()) {
        if (existing.companyId === data.companyId && existing.taxId === data.taxIdNormalized) {
          throw new ConflictException(
            `Ya existe un proveedor registrado con la identificación ${data.taxIdNormalized}.`,
          );
        }
      }
    }

    const now = new Date().toISOString();
    const record: SupplierRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      legalName: data.legalName,
      tradeName: data.tradeName,
      supplierType: data.supplierType,
      taxId: data.taxIdNormalized,
      email: data.email,
      phone: data.phone,
      address: data.address,
      paymentTermsDays: data.paymentTermsDays,
      defaultItbisRetentionPercent: Number(data.defaultItbisRetentionPercent).toFixed(2),
      defaultIsrRetentionPercent: Number(data.defaultIsrRetentionPercent).toFixed(2),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    this.store.suppliers.set(record.id, record);
    return record;
  }

  list(companyId?: string): SupplierRecord[] {
    const all = Array.from(this.store.suppliers.values());
    return companyId ? all.filter((s) => s.companyId === companyId) : all;
  }

  getById(id: string): SupplierRecord {
    const found = this.store.suppliers.get(id);
    if (!found) {
      throw new NotFoundException(`Proveedor ${id} no encontrado.`);
    }
    return found;
  }

  update(id: string, payload: unknown): SupplierRecord {
    const existing = this.getById(id);
    const parsed = updateSupplierSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Actualización de proveedor inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const updated: SupplierRecord = {
      ...existing,
      ...(data.legalName !== undefined ? { legalName: data.legalName } : {}),
      ...(data.tradeName !== undefined ? { tradeName: data.tradeName } : {}),
      ...(data.email !== undefined ? { email: data.email } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
      ...(data.address !== undefined ? { address: data.address } : {}),
      ...(data.paymentTermsDays !== undefined ? { paymentTermsDays: data.paymentTermsDays } : {}),
      ...(data.defaultItbisRetentionPercent !== undefined
        ? { defaultItbisRetentionPercent: Number(data.defaultItbisRetentionPercent).toFixed(2) }
        : {}),
      ...(data.defaultIsrRetentionPercent !== undefined
        ? { defaultIsrRetentionPercent: Number(data.defaultIsrRetentionPercent).toFixed(2) }
        : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      updatedAt: new Date().toISOString(),
    };

    this.store.suppliers.set(id, updated);
    return updated;
  }
}
