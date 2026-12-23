import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { DateRange, decodeDateRange, encodeDateRange, readChoice, readSortOrder, readText } from '../../../../shared/utils/saved-view-values';

const monthStart = (today: string): string => `${today.slice(0, 7)}-01`;
const defaultRange = (today: string): DateRange => ({ from: monthStart(today), to: today });

/** Sales and purchases reports share the same shape: a period plus a client-side search and sort. */
export interface TableReportFilters<S extends string> extends DateRange { search: string; sortBy: S; sortOrder: 'asc' | 'desc'; }

export const SALES_REPORT_SORT_FIELDS = ['date', 'id', 'customerName', 'status', 'total'] as const;
export const PURCHASES_REPORT_SORT_FIELDS = ['purchaseDate', 'invoiceNumber', 'vendorName', 'total'] as const;

export function buildTableReportConfiguration<S extends string>(filters: TableReportFilters<S>, today: string): SavedViewConfiguration {
  return {
    ...encodeDateRange(filters, today),
    search: filters.search.trim(), sortBy: filters.sortBy, sortOrder: filters.sortOrder,
  };
}

export function parseTableReportConfiguration<S extends string>(
  configuration: SavedViewConfiguration, today: string, sortFields: readonly S[], defaultSort: S,
): TableReportFilters<S> {
  return {
    ...decodeDateRange(configuration, today, defaultRange(today)),
    search: readText(configuration, 'search', 120),
    sortBy: readChoice(configuration, 'sortBy', sortFields, defaultSort),
    sortOrder: readSortOrder(configuration),
  };
}

export function buildPeriodConfiguration(range: DateRange, today: string): SavedViewConfiguration {
  return encodeDateRange(range, today);
}
export function parsePeriodConfiguration(configuration: SavedViewConfiguration, today: string): DateRange {
  return decodeDateRange(configuration, today, defaultRange(today));
}

export interface InventoryHistoryFilters extends DateRange { search: string; warehouseId: string; deadStockDays: number; }
export const DEAD_STOCK_DAY_OPTIONS = [30, 60, 90, 180, 365] as const;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildInventoryHistoryConfiguration(filters: InventoryHistoryFilters, today: string): SavedViewConfiguration {
  return {
    ...encodeDateRange(filters, today),
    search: filters.search.trim(), warehouseId: filters.warehouseId, deadStockDays: filters.deadStockDays,
  };
}

/** The warehouse id is only format-checked here; the page drops it if the warehouse is no longer listed. */
export function parseInventoryHistoryConfiguration(configuration: SavedViewConfiguration, today: string): InventoryHistoryFilters {
  const warehouseId = readText(configuration, 'warehouseId', 36);
  const deadStockDays = configuration['deadStockDays'];
  return {
    ...decodeDateRange(configuration, today, defaultRange(today)),
    search: readText(configuration, 'search', 120),
    warehouseId: UUID_PATTERN.test(warehouseId) ? warehouseId : '',
    deadStockDays: typeof deadStockDays === 'number' && (DEAD_STOCK_DAY_OPTIONS as readonly number[]).includes(deadStockDays) ? deadStockDays : 90,
  };
}
