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
import { DatabaseService } from '../database/database.service';
import { Phase1StoreService, type CustomerRecord } from '../store/phase1-store.service';

@Injectable()
export class CustomersService {
  constructor(
    @Inject(Phase1StoreService) private readonly store: Phase1StoreService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async create(payload: unknown): Promise<CustomerRecord> {
    const parsed = createCustomerSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de cliente inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;

    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      if (data.taxIdNormalized) {
        const dup = await repos.customers.findByTaxId(companyId, data.taxIdNormalized);
        if (dup) {
          throw new ConflictException(
            `Ya existe un cliente registrado con la identificación ${data.taxIdNormalized}.`,
          );
        }
      }
      const row = await repos.customers.create({
        companyId,
        legalName: data.legalName,
        tradeName: data.tradeName,
        taxId: data.taxIdNormalized,
        taxIdKind: data.taxIdKind,
        fiscalClassification: data.fiscalClassification,
        defaultEcfType: data.defaultEcfType,
        email: data.email,
        phone: data.phone,
        address: data.address,
        creditLimit: Number(data.creditLimit).toFixed(4),
        creditDays: data.creditDays,
      });
      return this.mapRow(row);
    }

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

  async list(companyId?: string, taxId?: string): Promise<CustomerRecord[]> {
    const cleanTaxId = taxId ? taxId.replace(/\D+/g, '') : undefined;
    const repos = this.database.repositories;
    let records: CustomerRecord[];
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.customers.listByCompany(resolvedCompanyId);
      records = rows.map((row) => this.mapRow(row));
    } else {
      const all = Array.from(this.store.customers.values());
      records = companyId ? all.filter((c) => c.companyId === companyId) : all;
    }

    if (cleanTaxId) {
      return records.filter((c) => c.taxId?.replace(/\D+/g, '').includes(cleanTaxId));
    }
    return records;
  }

  async getById(id: string): Promise<CustomerRecord> {
    const repos = this.database.repositories;
    if (repos) {
      const row = await repos.customers.findByIdAny(id);
      if (!row) {
        throw new NotFoundException(`Cliente ${id} no encontrado.`);
      }
      return this.mapRow(row);
    }

    const found = this.store.customers.get(id);
    if (!found) {
      throw new NotFoundException(`Cliente ${id} no encontrado.`);
    }
    return found;
  }

  async update(id: string, payload: unknown): Promise<CustomerRecord> {
    const existing = await this.getById(id);
    const parsed = updateCustomerSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Actualización de cliente inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const normalizedTaxId = data.taxId ? normalizeDominicanId(data.taxId) : existing.taxId;
    const repos = this.database.repositories;

    if (repos) {
      const row = await repos.customers.update(id, {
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
          ? { creditLimit: Number(data.creditLimit).toFixed(4) }
          : {}),
        ...(data.creditDays !== undefined ? { creditDays: data.creditDays } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      });
      if (!row) {
        throw new NotFoundException(`Cliente ${id} no encontrado.`);
      }
      return this.mapRow(row);
    }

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

  private mapRow(row: {
    id: string;
    companyId: string;
    legalName: string;
    tradeName: string | null;
    taxId: string | null;
    taxIdKind: string | null;
    fiscalClassification: CustomerRecord['fiscalClassification'];
    defaultEcfType: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    creditLimit: string;
    creditDays: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): CustomerRecord {
    return {
      id: row.id,
      companyId: row.companyId,
      legalName: row.legalName,
      tradeName: row.tradeName ?? undefined,
      taxId: row.taxId ?? undefined,
      taxIdKind:
        row.taxIdKind === 'RNC' || row.taxIdKind === 'CEDULA' ? row.taxIdKind : undefined,
      fiscalClassification: row.fiscalClassification,
      defaultEcfType: (row.defaultEcfType as CustomerRecord['defaultEcfType']) ?? 'E32',
      email: row.email ?? undefined,
      phone: row.phone ?? undefined,
      address: row.address ?? undefined,
      creditLimit: Number(row.creditLimit).toFixed(2),
      creditDays: row.creditDays,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
