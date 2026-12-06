import { ResourceListQuery } from '../../features/admin/domain/resource-list-query';

export function normalizeListQuery(
  query: ResourceListQuery = {},
): Required<Pick<ResourceListQuery, 'page' | 'limit' | 'search'>> & Pick<ResourceListQuery, 'sortBy' | 'sortOrder'> {
  return {
    page: query.page ?? 1,
    limit: query.limit ?? 5,
    search: query.search?.trim() ?? '',
    ...(query.sortBy ? { sortBy: query.sortBy } : {}),
    ...(query.sortOrder ? { sortOrder: query.sortOrder } : {}),
  };
}
