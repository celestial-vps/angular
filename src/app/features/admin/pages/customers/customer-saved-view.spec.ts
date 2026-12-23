import { buildCustomerViewConfiguration, parseCustomerViewConfiguration } from './customer-saved-view';

describe('customer saved views', () => {
  it('round-trips search and sorting', () => {
    const stored = buildCustomerViewConfiguration({ search: '  Budi ', sortBy: 'salesmanName', sortOrder: 'desc' });
    expect(stored).toEqual({ search: 'Budi', sortBy: 'salesmanName', sortOrder: 'desc' });
    expect(parseCustomerViewConfiguration(stored)).toEqual({ search: 'Budi', sortBy: 'salesmanName', sortOrder: 'desc' });
  });

  it('ignores unknown sort fields and malformed values', () => {
    expect(parseCustomerViewConfiguration({ search: 42, sortBy: 'password', sortOrder: 'sideways' })).toEqual({ search: '', sortBy: 'name', sortOrder: 'asc' });
  });

  it('limits the search text length', () => {
    expect(parseCustomerViewConfiguration({ search: 'a'.repeat(500) }).search).toHaveLength(120);
  });
});
