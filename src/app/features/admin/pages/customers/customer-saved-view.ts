import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { readChoice, readSortOrder, readText } from '../../../../shared/utils/saved-view-values';

export interface CustomerListFilters { search: string; sortBy: string; sortOrder: 'asc' | 'desc'; }

const SORT_FIELDS = ['name', 'salesmanName', 'active'] as const;

export function buildCustomerViewConfiguration(filters: CustomerListFilters): SavedViewConfiguration {
  return { search: filters.search.trim(), sortBy: filters.sortBy, sortOrder: filters.sortOrder };
}

/** Unknown sort fields and malformed values fall back to the defaults. */
export function parseCustomerViewConfiguration(configuration: SavedViewConfiguration): CustomerListFilters {
  return {
    search: readText(configuration, 'search', 120),
    sortBy: readChoice(configuration, 'sortBy', SORT_FIELDS, 'name'),
    sortOrder: readSortOrder(configuration),
  };
}
