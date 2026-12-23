import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { InventoryReplenishmentApiService } from './inventory-replenishment-api.service';

describe('InventoryReplenishmentApiService', () => {
  let api: InventoryReplenishmentApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    api = TestBed.inject(InventoryReplenishmentApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends paging and minimum quantity for branch recommendations', () => {
    let result: unknown;
    api.getBranchRecommendations({ page: 2, limit: 25, minimumQuantity: 5 }).subscribe((page) => (result = page));
    const request = http.expectOne((pending) => pending.url === '/api/v1/inventory/planning/replenishment');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('limit')).toBe('25');
    expect(request.request.params.get('minimumQuantity')).toBe('5');
    request.flush({ message: 'Success', data: { data: [], pagination: { page: 2, limit: 25, total: 0 } } });
    expect(result).toEqual({ data: [], pagination: { page: 2, limit: 25, total: 0 } });
  });

  it('posts an empty body for all warehouses and the warehouse id when scoped', () => {
    api.createDraftPurchaseOrders().subscribe();
    const all = http.expectOne('/api/v1/inventory/purchase-orders/from-reorder-plan');
    expect(all.request.method).toBe('POST');
    expect(all.request.body).toEqual({});
    all.flush({ message: 'Success', data: { createdOrders: [], skippedItems: 0, reason: 'NO_REORDER_SETTINGS' } });

    let result: unknown;
    api.createDraftPurchaseOrders('w1').subscribe((plan) => (result = plan));
    const scoped = http.expectOne('/api/v1/inventory/purchase-orders/from-reorder-plan');
    expect(scoped.request.body).toEqual({ warehouseId: 'w1' });
    scoped.flush({ message: 'Success', data: { createdOrders: [{ id: 'po1' }], skippedItems: 2, evaluatedItems: 9 } });
    expect(result).toEqual({ createdOrders: [{ id: 'po1' }], skippedItems: 2, evaluatedItems: 9 });
  });
});
