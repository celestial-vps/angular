import { Observable } from 'rxjs';
import { PageResponse } from '../../../shared/models/pagination.models';
import { ProductCategory } from './models/product-category.models';
import { ResourceListQuery } from './resource-list-query';

export interface ProductCategoryRepository {
  getProductCategories(query?: ResourceListQuery & { includeInactive?: boolean }): Observable<PageResponse<ProductCategory>>;
  createProductCategory(request: Omit<ProductCategory, 'id'>): Observable<ProductCategory>;
  updateProductCategory(id: string, request: Partial<Omit<ProductCategory, 'id'>>): Observable<ProductCategory>;
  deactivateProductCategory(id: string): Observable<void>;
}
