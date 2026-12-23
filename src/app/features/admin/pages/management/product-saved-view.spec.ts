import { buildProductViewConfiguration, parseProductViewConfiguration } from './product-saved-view';

describe('product saved views', () => {
  it('round-trips search and a sortable column', () => {
    const stored = buildProductViewConfiguration({ search: ' kopi ', sortBy: 'stock', sortOrder: 'desc' });
    expect(stored).toEqual({ search: 'kopi', sortBy: 'stock', sortOrder: 'desc' });
    expect(parseProductViewConfiguration(stored)).toEqual({ search: 'kopi', sortBy: 'stock', sortOrder: 'desc' });
  });

  it('falls back to sorting by name for unknown columns', () => {
    expect(parseProductViewConfiguration({ sortBy: 'costPrice', sortOrder: 'up' })).toEqual({ search: '', sortBy: 'name', sortOrder: 'asc' });
  });
});
