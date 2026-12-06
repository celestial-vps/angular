export interface PageResponse<T> {
  data: T[];
  pagination: { page: number; limit: number; total: number };
}
