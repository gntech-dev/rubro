import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { normalizeDominicanId } from '@rubro/locale-do';
import { createCustomerSchema, updateCustomerSchema } from '@rubro/shared';
import { Phase1StoreService, type CustomerRecord } from '../store/phase1-store.service';

@Injectable()
export class CustomersService {
  constructor(@Inject(Phase1StoreService) private readonly store: Phase1StoreService) {}

  create(payload: unknown): CustomerRecord {
    const parsed = createCustomerSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de cliente inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    if (data.taxIdNormalized) {
      for (const existing of this.store.customers.values()) {
        if (
          existing.companyId === data.companyId &&
          existing.taxId === data.taxIdNormalized
        ) {
          throw new ConflictException(
            `Ya existe un cliente registrado con la identificación ${data.taxIdNormalized}.`,
          );
        }
      }
    }

    const now = new Date().toISOString();
    const record: CustomerRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      legalName: data.legalName,
      tradeName: data.tradeName,
      taxId: data.taxIdNormalized,
      taxIdKind: data.taxIdKind,
      fiscalClassification: data.fiscalClassification,
      defaultEcfType: data.defaultEcfType,
      email: data.email,
      phone: data.phone,
      address: data.address,
      creditLimit: Number(data.creditLimit).toFixed(2),
      creditDays: data.creditDays,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    this.store.customers.set(record.id, record);
    return record;
  }

  list(companyId?: string): CustomerRecord[] {
    const all = Array.from(this.store.customers.values());
    return companyId ? all.filter((c) => c.companyId === companyId) : all;
  }

  getById(id: string): CustomerRecord {
    const found = this.store.customers.get(id);
    if (!found) {
      throw new NotFoundException(`Cliente ${id} no encontrado.`);
    }
    return found;
  }

  update(id: string, payload: unknown): CustomerRecord {
    const existing = this.getById(id);
    const parsed = updateCustomerSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Actualización de cliente inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const normalizedTaxId = data.taxId ? normalizeDominicanId(data.taxId) : existing.taxId;
    const updated: CustomerRecord = {
      ...existing,
      ...(data.legalName !== undefined ? { legalName: data.legalName } : {}),
      ...(data.tradeName !== undefined ? { tradeName: data.tradeName } : {}),
      ...(normalizedTaxId !== undefined ? { taxId: normalizedTaxId } : {}),
      ...(data.taxId
        ? { taxIdKind: normalizedTaxId!.length === 9 ? 'RNC' : 'CEDULA' }
        : {}),
      ...(data.fiscalClassification !== undefined
        ? { fiscalClassification: data.fiscalClassification }
        : {}),
      ...(data.defaultEcfType !== undefined ? { defaultEcfType: data.defaultEcfType } : {}),
      ...(data.email !== undefined ? { email: data.email } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
      ...(data.address !== undefined ? { address: data.address } : {}),
      ...(data.creditLimit !== undefined
        ? { creditLimit: Number(data.creditLimit).toFixed(2) }
        : {}),
      ...(data.creditDays !== undefined ? { creditDays: data.creditDays } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      updatedAt: new Date().toISOString(),
    };

    this.store.customers.set(id, updated);
    return updated;
  }
}
