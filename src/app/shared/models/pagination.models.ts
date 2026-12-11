export interface PageResponse<T> {
  data: T[];
  pagination: { page: number; limit: number; total: number };
}

export interface CursorPageResponse<T> {
  data: T[];
  pagination: { limit: number; hasMore: boolean; nextCursor: string | null };
}
