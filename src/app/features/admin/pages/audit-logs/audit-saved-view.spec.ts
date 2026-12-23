import { buildAuditViewConfiguration, parseAuditViewConfiguration } from './audit-saved-view';

const filters = { action: ' product.updated ', resourceType: 'product', outcome: 'failure', from: '2026-11-20', to: '2026-12-20' };

describe('audit saved views', () => {
  it('stores trimmed filters with a range relative to today', () => {
    expect(buildAuditViewConfiguration(filters, '2026-12-20')).toEqual({ action: 'product.updated', resourceType: 'product', outcome: 'failure', periodDays: 30 });
  });

  it('stores a range that does not end today as fixed dates', () => {
    expect(buildAuditViewConfiguration({ ...filters, to: '2026-12-10' }, '2026-12-20')).toEqual({
      action: 'product.updated', resourceType: 'product', outcome: 'failure', from: '2026-11-20', to: '2026-12-10',
    });
  });

  it('rebuilds a relative range from the current day', () => {
    const parsed = parseAuditViewConfiguration({ action: 'x', outcome: 'success', periodDays: 7 }, '2027-01-03');
    expect(parsed).toEqual({ action: 'x', resourceType: '', outcome: 'success', from: '2026-12-27', to: '2027-01-03' });
  });

  it('falls back to the last 30 days and safe values for malformed stored data', () => {
    const parsed = parseAuditViewConfiguration({ action: 5, outcome: 'drop table', from: 'yesterday', to: '2026-01-01', periodDays: -4 }, '2026-12-20');
    expect(parsed).toEqual({ action: '', resourceType: '', outcome: '', from: '2026-11-20', to: '2026-12-20' });
  });
});
