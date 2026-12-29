import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createItemSchema, updateItemSchema } from '@rubro/shared';
import { Phase1StoreService, type ItemRecord } from '../store/phase1-store.service';

@Injectable()
export class ItemsService {
  constructor(@Inject(Phase1StoreService) private readonly store: Phase1StoreService) {}

  create(payload: unknown): ItemRecord {
    const parsed = createItemSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Datos de artículo inválidos',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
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

  list(companyId?: string): ItemRecord[] {
    const all = Array.from(this.store.items.values());
    return companyId ? all.filter((i) => i.companyId === companyId) : all;
  }

  getById(id: string): ItemRecord {
    const found = this.store.items.get(id);
    if (!found) {
      throw new NotFoundException(`Artículo ${id} no encontrado.`);
    }
    return found;
  }

  update(id: string, payload: unknown): ItemRecord {
    const existing = this.getById(id);
    const parsed = updateItemSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({
        title: 'Actualización de artículo inválida',
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const updated: ItemRecord = {
      ...existing,
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.barcode !== undefined ? { barcode: data.barcode } : {}),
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
}
