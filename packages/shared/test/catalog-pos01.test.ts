import { describe, expect, it } from 'vitest';
import { createItemSchema, updateItemSchema } from '../src/schemas/catalog.js';

describe('catalog schemas (POS-01)', () => {
  it('accepts optional commercial category and safe image URLs', () => {
    const withHttps = createItemSchema.safeParse({
      sku: 'BEB-001',
      name: 'Agua Mineral 20oz',
      category: 'Bebidas',
      imageUrl: 'https://cdn.example.com/agua.jpg',
      unitPrice: '50.00',
    });
    expect(withHttps.success).toBe(true);

    const withRelative = createItemSchema.safeParse({
      sku: 'BEB-002',
      name: 'Jugo Natural',
      imageUrl: '/images/jugo.png',
      unitPrice: '75.00',
    });
    expect(withRelative.success).toBe(true);
  });

  it('rejects unsafe imageUrl schemes and allows clearing category/imageUrl on update', () => {
    const unsafe = createItemSchema.safeParse({
      sku: 'BAD-001',
      name: 'Artículo inválido',
      imageUrl: 'javascript:alert(1)',
      unitPrice: '10.00',
    });
    expect(unsafe.success).toBe(false);

    const protocolRelative = createItemSchema.safeParse({
      sku: 'BAD-002',
      name: 'Artículo inválido 2',
      imageUrl: '//evil.example.com/x.png',
      unitPrice: '10.00',
    });
    expect(protocolRelative.success).toBe(false);

    const clearPatch = updateItemSchema.safeParse({
      category: null,
      imageUrl: null,
    });
    expect(clearPatch.success).toBe(true);
  });
});
