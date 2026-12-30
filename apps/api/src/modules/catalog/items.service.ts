import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createItemSchema, updateItemSchema } from '@rubro/shared';
import { DatabaseService } from '../database/database.service';
import { Phase1StoreService, type ItemRecord } from '../store/phase1-store.service';

@Injectable()
export class ItemsService {
  constructor(
    @Inject(Phase1StoreService) private readonly store: Phase1StoreService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async create(payload: unknown): Promise<ItemRecord> {
    const parsed = createItemSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de artículo inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const category = data.category && data.category.length > 0 ? data.category : undefined;
    const imageUrl = data.imageUrl && data.imageUrl.length > 0 ? data.imageUrl : undefined;
    const repos = this.database.repositories;

    if (repos) {
      const companyId = await this.database.resolveCompanyId(data.companyId);
      const dup = await repos.items.findBySku(companyId, data.sku);
      if (dup) {
        throw new ConflictException(`Ya existe un artículo con el SKU ${data.sku}.`);
      }
      const row = await repos.items.create({
        companyId,
        sku: data.sku,
        barcode: data.barcode,
        name: data.name,
        description: data.description,
        category: category ?? null,
        imageUrl: imageUrl ?? null,
        itemType: data.itemType,
        unitOfMeasure: data.unitOfMeasure,
        unitPrice: Number(data.unitPrice).toFixed(4),
        referenceCost: Number(data.referenceCost).toFixed(4),
        taxCategory: data.taxCategory,
        priceIncludesTax: data.priceIncludesTax,
      });
      return this.mapRow(row);
    }

    for (const existing of this.store.items.values()) {
      if (existing.companyId === data.companyId && existing.sku === data.sku) {
        throw new ConflictException(`Ya existe un artículo con el SKU ${data.sku}.`);
      }
    }

    const now = new Date().toISOString();
    const record: ItemRecord = {
      id: randomUUID(),
      companyId: data.companyId,
      sku: data.sku,
      barcode: data.barcode,
      name: data.name,
      description: data.description,
      category,
      imageUrl,
      itemType: data.itemType,
      unitOfMeasure: data.unitOfMeasure,
      unitPrice: Number(data.unitPrice).toFixed(4),
      referenceCost: Number(data.referenceCost).toFixed(4),
      taxCategory: data.taxCategory,
      priceIncludesTax: data.priceIncludesTax,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    this.store.items.set(record.id, record);
    return record;
  }

  async list(companyId?: string, category?: string): Promise<ItemRecord[]> {
    const normalizedCategory = category?.trim().toLowerCase();
    const repos = this.database.repositories;
    let items: ItemRecord[];
    if (repos) {
      const resolvedCompanyId = await this.database.resolveCompanyId(companyId);
      const rows = await repos.items.listByCompany(resolvedCompanyId);
      items = rows.map((row) => this.mapRow(row));
    } else {
      const all = Array.from(this.store.items.values());
      items = companyId ? all.filter((i) => i.companyId === companyId) : all;
    }

    if (normalizedCategory) {
      return items.filter(
        (item) => (item.category ?? '').trim().toLowerCase() === normalizedCategory,
      );
    }
    return items;
  }

  async getById(id: string): Promise<ItemRecord> {
    const repos = this.database.repositories;
    if (repos) {
      const row = await repos.items.findByIdAny(id);
      if (!row) {
        throw new NotFoundException(`Artículo ${id} no encontrado.`);
      }
      return this.mapRow(row);
    }

    const found = this.store.items.get(id);
    if (!found) {
      throw new NotFoundException(`Artículo ${id} no encontrado.`);
    }
    return found;
  }

  async update(id: string, payload: unknown): Promise<ItemRecord> {
    const existing = await this.getById(id);
    const parsed = updateItemSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Actualización de artículo inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const repos = this.database.repositories;

    if (repos) {
      const row = await repos.items.update(id, {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.barcode !== undefined ? { barcode: data.barcode || null } : {}),
        ...(data.category !== undefined ? { category: data.category || null } : {}),
        ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl || null } : {}),
        ...(data.unitOfMeasure !== undefined ? { unitOfMeasure: data.unitOfMeasure } : {}),
        ...(data.unitPrice !== undefined ? { unitPrice: Number(data.unitPrice).toFixed(4) } : {}),
        ...(data.referenceCost !== undefined
          ? { referenceCost: Number(data.referenceCost).toFixed(4) }
          : {}),
        ...(data.taxCategory !== undefined ? { taxCategory: data.taxCategory } : {}),
        ...(data.priceIncludesTax !== undefined ? { priceIncludesTax: data.priceIncludesTax } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      });
      if (!row) {
        throw new NotFoundException(`Artículo ${id} no encontrado.`);
      }
      return this.mapRow(row);
    }

    const updated: ItemRecord = {
      ...existing,
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.barcode !== undefined ? { barcode: data.barcode || undefined } : {}),
      ...(data.category !== undefined ? { category: data.category || undefined } : {}),
      ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl || undefined } : {}),
      ...(data.unitOfMeasure !== undefined ? { unitOfMeasure: data.unitOfMeasure } : {}),
      ...(data.unitPrice !== undefined ? { unitPrice: Number(data.unitPrice).toFixed(4) } : {}),
      ...(data.referenceCost !== undefined
        ? { referenceCost: Number(data.referenceCost).toFixed(4) }
        : {}),
      ...(data.taxCategory !== undefined ? { taxCategory: data.taxCategory } : {}),
      ...(data.priceIncludesTax !== undefined ? { priceIncludesTax: data.priceIncludesTax } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      updatedAt: new Date().toISOString(),
    };

    this.store.items.set(id, updated);
    return updated;
  }

  private mapRow(row: {
    id: string;
    companyId: string;
    sku: string;
    barcode: string | null;
    name: string;
    description: string | null;
    category: string | null;
    imageUrl: string | null;
    itemType: 'PRODUCT' | 'SERVICE';
    unitOfMeasure: string;
    unitPrice: string;
    referenceCost: string;
    taxCategory: ItemRecord['taxCategory'];
    priceIncludesTax: boolean;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): ItemRecord {
    return {
      id: row.id,
      companyId: row.companyId,
      sku: row.sku,
      barcode: row.barcode ?? undefined,
      name: row.name,
      description: row.description ?? undefined,
      category: row.category ?? undefined,
      imageUrl: row.imageUrl ?? undefined,
      itemType: row.itemType,
      unitOfMeasure: row.unitOfMeasure,
      unitPrice: row.unitPrice,
      referenceCost: row.referenceCost,
      taxCategory: row.taxCategory,
      priceIncludesTax: row.priceIncludesTax,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
