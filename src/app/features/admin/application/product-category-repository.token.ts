import { InjectionToken } from '@angular/core';
import { ProductCategoryRepository } from '../domain/product-category-repository';

export const PRODUCT_CATEGORY_REPOSITORY = new InjectionToken<ProductCategoryRepository>(
  'PRODUCT_CATEGORY_REPOSITORY',
);
