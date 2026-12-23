import {
  buildInventoryHistoryConfiguration, buildPeriodConfiguration, buildTableReportConfiguration, parseInventoryHistoryConfiguration,
  parsePeriodConfiguration, parseTableReportConfiguration, PURCHASES_REPORT_SORT_FIELDS, SALES_REPORT_SORT_FIELDS,
} from './report-saved-views';

const today = '2026-12-20';

describe('report saved views', () => {
  it('keeps the default month-to-date period current', () => {
    const stored = buildTableReportConfiguration({ from: '2026-12-01', to: today, search: ' toko ', sortBy: 'total', sortOrder: 'desc' }, today);
    expect(stored).toEqual({ period: 'month-to-date', search: 'toko', sortBy: 'total', sortOrder: 'desc' });
    expect(parseTableReportConfiguration(stored, '2027-03-09', SALES_REPORT_SORT_FIELDS, 'date')).toEqual({
      from: '2027-03-01', to: '2027-03-09', search: 'toko', sortBy: 'total', sortOrder: 'desc',
    });
  });

  it('rejects sort fields that belong to another report', () => {
    const parsed = parseTableReportConfiguration({ sortBy: 'customerName' }, today, PURCHASES_REPORT_SORT_FIELDS, 'purchaseDate');
    expect(parsed.sortBy).toBe('purchaseDate');
    expect(parsed.from).toBe('2026-12-01');
  });

  it('stores a closed period such as last month as fixed dates', () => {
    const stored = buildPeriodConfiguration({ from: '2026-11-01', to: '2026-11-30' }, today);
    expect(stored).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(parsePeriodConfiguration(stored, '2027-06-01')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('round-trips inventory history filters and drops invalid values', () => {
    const warehouseId = '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
    const stored = buildInventoryHistoryConfiguration({ from: '2026-12-13', to: today, search: 'SKU-1', warehouseId, deadStockDays: 180 }, today);
    expect(stored).toEqual({ periodDays: 7, search: 'SKU-1', warehouseId, deadStockDays: 180 });
    expect(parseInventoryHistoryConfiguration(stored, today)).toEqual({ from: '2026-12-13', to: today, search: 'SKU-1', warehouseId, deadStockDays: 180 });
    expect(parseInventoryHistoryConfiguration({ warehouseId: "1' OR 1=1", deadStockDays: 45 }, today)).toEqual({
      from: '2026-12-01', to: today, search: '', warehouseId: '', deadStockDays: 90,
    });
  });
});
