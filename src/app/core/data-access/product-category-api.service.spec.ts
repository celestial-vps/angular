import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProductCategoryApiService } from './product-category-api.service';

describe('ProductCategoryApiService', () => {
  let api: ProductCategoryApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProductCategoryApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads categories through the registered GET route with normalized query params', () => {
    let result: unknown;
    api
      .getProductCategories({
        page: 2,
        limit: 5,
        search: ' Minuman ',
        includeInactive: true,
        sortBy: 'active',
        sortOrder: 'desc',
      })
      .subscribe((response) => (result = response));

    const request = http.expectOne(
      (pending) =>
        pending.url === '/api/v1/product-categories' &&
        pending.params.get('page') === '2' &&
        pending.params.get('limit') === '5' &&
        pending.params.get('search') === 'Minuman' &&
        pending.params.get('includeInactive') === 'true' &&
        pending.params.get('sortBy') === 'active' &&
        pending.params.get('sortOrder') === 'desc',
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      data: [],
      pagination: { page: 2, limit: 5, total: 0 },
    });

    expect(result).toEqual({
      data: [],
      pagination: { page: 2, limit: 5, total: 0 },
    });
  });
});
