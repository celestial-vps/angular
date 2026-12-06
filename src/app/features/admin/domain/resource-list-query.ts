export interface ResourceListQuery {
  page?: number;
  limit?: number;
  search?: string;
  activeOnly?: boolean;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}
