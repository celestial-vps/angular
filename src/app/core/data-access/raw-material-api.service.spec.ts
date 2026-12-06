import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { RawMaterialApiService } from './raw-material-api.service';

describe('RawMaterialApiService', () => {
  let api: RawMaterialApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(RawMaterialApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('normalizes decimal database fields in raw material responses', () => {
    let response: unknown;
    api.getRawMaterials().subscribe((materials) => (response = materials));
    const request = http.expectOne({ method: 'POST', url: '/api/v1/raw-materials/q' });
    expect(request.request.body).toEqual({ page: 1, limit: 5, search: '' });
    request.flush({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440040',
          sku: 'BEAN-01',
          name: 'Biji kopi',
          category: 'Minuman',
          unit: 'kg',
          stock: '12.500',
          reorderLevel: '3.000',
          unitCost: '45000.00',
          active: true,
        },
      ],
      pagination: { page: 1, limit: 5, total: 1 },
    });

    expect(response).toEqual({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440040',
          sku: 'BEAN-01',
          name: 'Biji kopi',
          category: 'Minuman',
          unit: 'kg',
          stock: 12.5,
          reorderLevel: 3,
          unitCost: 45000,
          active: true,
        },
      ],
      pagination: { page: 1, limit: 5, total: 1 },
    });
  });
});
