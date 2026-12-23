import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { readChoice, readSortOrder, readText } from '../../../../shared/utils/saved-view-values';

export interface ProductListFilters { search: string; sortBy: string; sortOrder: 'asc' | 'desc'; }

/** Must match the sortable columns in product-management-page.html. */
const SORT_FIELDS = ['name', 'salePrice', 'stock', 'active'] as const;

export function buildProductViewConfiguration(filters: ProductListFilters): SavedViewConfiguration {
  return { search: filters.search.trim(), sortBy: filters.sortBy, sortOrder: filters.sortOrder };
}

export function parseProductViewConfiguration(configuration: SavedViewConfiguration): ProductListFilters {
  return {
    search: readText(configuration, 'search', 120),
    sortBy: readChoice(configuration, 'sortBy', SORT_FIELDS, 'name'),
    sortOrder: readSortOrder(configuration),
  };
}
