import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { InventoryLossApiService } from './inventory-loss-api.service';

describe('InventoryLossApiService', () => {
  let api: InventoryLossApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(InventoryLossApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads one filtered page of inventory losses and normalizes numeric values', () => {
    let result: unknown;
    api.getInventoryLosses({
      page: 2,
      limit: 10,
      search: 'expired',
      sortBy: 'occurredAt',
      sortOrder: 'desc',
    }).subscribe((page) => {
      result = page;
    });

    const request = http.expectOne({ method: 'POST', url: '/api/v1/inventory-losses/q' });
    expect(request.request.body).toEqual({
      page: 2,
      limit: 10,
      search: 'expired',
      sortBy: 'occurredAt',
      sortOrder: 'desc',
    });
    request.flush({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440042',
          inventoryType: 'product',
          productId: '550e8400-e29b-41d4-a716-446655440041',
          rawMaterialId: null,
          itemName: 'Kopi',
          quantity: '2',
          reason: 'expired',
          occurredAt: '2026-11-27T00:00:00.000Z',
          unitCost: '10000',
          totalCost: '20000',
          notes: null,
        },
      ],
      pagination: { page: 2, limit: 10, total: 11 },
    });

    expect(result).toEqual({
      data: [
        expect.objectContaining({
          itemName: 'Kopi',
          quantity: 2,
          totalCost: 20000,
        }),
      ],
      pagination: { page: 2, limit: 10, total: 11 },
    });
  });
});
