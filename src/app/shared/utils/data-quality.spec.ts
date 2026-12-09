import { describe, expect, it } from 'vitest';
import { buildDataQualityIssues } from './data-quality';

describe('buildDataQualityIssues', () => {
  it('flags duplicate codes, negative stock, missing required values, and unbalanced journals', () => {
    const issues = buildDataQualityIssues({
      products: [
        { id: 'p1', name: 'Produk A', sku: 'DUP', category: 'Minuman', unit: 'pcs', salePrice: 1, stock: 0, active: true },
        { id: 'p2', name: 'Produk B', sku: 'dup', category: 'Minuman', unit: 'pcs', salePrice: 1, stock: 0, active: true },
        { id: 'p3', name: '', sku: '', category: '', unit: '', salePrice: 0, stock: 0, active: true },
      ],
      rawMaterials: [],
      employees: [],
      balances: [{
        id: 'b1', itemType: 'product', itemId: 'p1', sku: 'DUP', name: 'Produk A', unit: 'pcs',
        trackingMode: 'none', location: { id: 'l1', code: 'A1', name: 'Rak A1', warehouseId: 'w1' },
        onHand: '-2', reserved: '0', available: '-2', averageCost: '0', totalValue: '0',
      }],
      journals: [{
        id: 'j1', entryDate: '2026-01-01', description: 'Jurnal uji', sourceType: null, sourceId: null,
        createdAt: '2026-01-01T00:00:00Z',
        lines: [
          { id: 'l1', accountId: 'a1', accountCode: '1', accountName: 'Kas', description: null, debit: 100, credit: 0 },
          { id: 'l2', accountId: 'a2', accountCode: '2', accountName: 'Pendapatan', description: null, debit: 0, credit: 90 },
        ],
      }],
    });

    expect(issues.map((issue) => issue.category)).toEqual(expect.arrayContaining([
      'SKU ganda',
      'Data wajib kosong',
      'Stok negatif',
      'Jurnal tidak seimbang',
    ]));
  });

  it('does not flag balanced journals or unique SKU values', () => {
    const issues = buildDataQualityIssues({
      products: [
        { id: 'p1', name: 'Produk A', sku: 'A', category: 'Minuman', unit: 'pcs', salePrice: 1, stock: 0, active: true },
      ],
      rawMaterials: [],
      employees: [],
      balances: [],
      journals: [{
        id: 'j1', entryDate: '2026-01-01', description: 'Seimbang', sourceType: null, sourceId: null,
        createdAt: '2026-01-01T00:00:00Z',
        lines: [
          { id: 'l1', accountId: 'a1', accountCode: '1', accountName: 'Kas', description: null, debit: '100.00', credit: '0' },
          { id: 'l2', accountId: 'a2', accountCode: '2', accountName: 'Pendapatan', description: null, debit: '0', credit: '100' },
        ],
      }],
    });

    expect(issues).toEqual([]);
  });
});
