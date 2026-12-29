import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createSupplierSchema, updateSupplierSchema } from '@rubro/shared';
import { DatabaseService } from '../database/database.service';
import { Phase2StoreService, type SupplierRecord } from '../store/phase2-store.service';

@Injectable()
export class SuppliersService {
  constructor(
    @Inject(Phase2StoreService) private readonly store: Phase2StoreService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async create(payload: unknown): Promise<SupplierRecord> {
    const parsed = createSupplierSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de proveedor inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;

    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      if (data.taxIdNormalized) {
        const dup = await repos.suppliers.findByTaxId(companyId, data.taxIdNormalized);
        if (dup) {
          throw new ConflictException(
            `Ya existe un proveedor registrado con la identificación ${data.taxIdNormalized}.`,
          );
        }
      }
      const row = await repos.suppliers.create({
        companyId,
        legalName: data.legalName,
        tradeName: data.tradeName,
        supplierType: data.supplierType,
        taxId: data.taxIdNormalized,
        email: data.email,
        phone: data.phone,
        address: data.address,
        paymentTermsDays: data.paymentTermsDays,
        defaultItbisRetentionPercent: Number(data.defaultItbisRetentionPercent).toFixed(4),
        defaultIsrRetentionPercent: Number(data.defaultIsrRetentionPercent).toFixed(4),
      });
      return this.mapRow(row);
    }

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

  async list(companyId?: string): Promise<SupplierRecord[]> {
    const repos = this.database.repositories;
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.suppliers.listByCompany(resolvedCompanyId);
      return rows.map((row) => this.mapRow(row));
    }

    const all = Array.from(this.store.suppliers.values());
    return companyId ? all.filter((s) => s.companyId === companyId) : all;
  }

  async getById(id: string): Promise<SupplierRecord> {
    const repos = this.database.repositories;
    if (repos) {
      const row = await repos.suppliers.findById(id);
      if (!row) {
        throw new NotFoundException(`Proveedor ${id} no encontrado.`);
      }
      return this.mapRow(row);
    }

    const found = this.store.suppliers.get(id);
    if (!found) {
      throw new NotFoundException(`Proveedor ${id} no encontrado.`);
    }
    return found;
  }

  async update(id: string, payload: unknown): Promise<SupplierRecord> {
    const existing = await this.getById(id);
    const parsed = updateSupplierSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Actualización de proveedor inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;

    if (repos) {
      const row = await repos.suppliers.update(id, {
        ...(data.legalName !== undefined ? { legalName: data.legalName } : {}),
        ...(data.tradeName !== undefined ? { tradeName: data.tradeName } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.address !== undefined ? { address: data.address } : {}),
        ...(data.paymentTermsDays !== undefined ? { paymentTermsDays: data.paymentTermsDays } : {}),
        ...(data.defaultItbisRetentionPercent !== undefined
          ? { defaultItbisRetentionPercent: Number(data.defaultItbisRetentionPercent).toFixed(4) }
          : {}),
        ...(data.defaultIsrRetentionPercent !== undefined
          ? { defaultIsrRetentionPercent: Number(data.defaultIsrRetentionPercent).toFixed(4) }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      });
      if (!row) {
        throw new NotFoundException(`Proveedor ${id} no encontrado.`);
      }
      return this.mapRow(row);
    }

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

  private mapRow(row: {
    id: string;
    companyId: string;
    legalName: string;
    tradeName: string | null;
    supplierType: SupplierRecord['supplierType'];
    taxId: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    paymentTermsDays: number;
    defaultItbisRetentionPercent: string;
    defaultIsrRetentionPercent: string;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): SupplierRecord {
    return {
      id: row.id,
      companyId: row.companyId,
      legalName: row.legalName,
      tradeName: row.tradeName ?? undefined,
      supplierType: row.supplierType,
      taxId: row.taxId ?? undefined,
      email: row.email ?? undefined,
      phone: row.phone ?? undefined,
      address: row.address ?? undefined,
      paymentTermsDays: row.paymentTermsDays,
      defaultItbisRetentionPercent: Number(row.defaultItbisRetentionPercent).toFixed(2),
      defaultIsrRetentionPercent: Number(row.defaultIsrRetentionPercent).toFixed(2),
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
