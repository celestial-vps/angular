import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { InventoryWorkflowApiService } from './inventory-workflow-api.service';

describe('InventoryWorkflowApiService', () => {
  let api: InventoryWorkflowApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(InventoryWorkflowApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a purchase order with a product item', () => {
    let response: unknown;
    api.createPurchaseOrder({
      vendorId: 'vendor-1',
      warehouseId: 'warehouse-1',
      items: [{
        itemType: 'product',
        itemId: 'product-1',
        orderedQuantity: '4',
        unitCost: '12.50',
      }],
    }).subscribe((result) => {
      response = result;
    });

    const request = http.expectOne('/api/v1/inventory/purchase-orders');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.items[0].itemType).toBe('product');
    request.flush({ message: 'Success', data: { id: 'po-1', status: 'draft' } });

    expect(response).toEqual({ id: 'po-1', status: 'draft' });
  });

  it('loads the purchase price variance report for the requested period', () => {
    let response: unknown;
    api.getPurchasePriceVariance({ from: '2026-12-01', to: '2026-12-31', page: 1, limit: 100 })
      .subscribe((result) => (response = result));

    const request = http.expectOne(
      '/api/v1/inventory/purchase-orders/price-variance?from=2026-12-01&to=2026-12-31&page=1&limit=100',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ message: 'Success', data: { summary: { varianceTotal: 20 }, data: [] } });
    expect(response).toEqual({ summary: { varianceTotal: 20 }, data: [] });
  });

  it('creates a shipment with item-level quantities for partial fulfillment', () => {
    api.createFulfillmentShipment('fulfillment-1', {
      carrier: 'Courier',
      trackingNumber: 'TRACK-1',
      items: [{ saleItemId: 'sale-item-1', quantity: '2' }],
    }).subscribe();
    const request = http.expectOne('/api/v1/inventory/fulfillment/orders/fulfillment-1/shipments');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.items).toEqual([{ saleItemId: 'sale-item-1', quantity: '2' }]);
    request.flush({ message: 'Success', data: { id: 'fulfillment-1', status: 'partially_shipped' } });

    api.deliverFulfillmentShipment('shipment-1').subscribe();
    const delivery = http.expectOne('/api/v1/inventory/fulfillment/shipments/shipment-1/deliver');
    expect(delivery.request.method).toBe('POST');
    delivery.flush({ message: 'Success', data: { id: 'shipment-1', status: 'delivered' } });
  });

  it('sends recall hold actions to the selected target endpoint', () => {
    let response: unknown;
    api.setRecallHold({
      targetType: 'lot',
      targetId: 'lot-1',
      itemType: 'product',
      itemId: 'product-1',
      itemName: 'Product',
      sku: 'SKU-1',
      identifier: 'LOT-1',
      expiryDate: null,
      quantity: '2',
      isOnHold: false,
      isDirectlyHeld: false,
      locationName: 'Shelf',
      warehouseName: 'Main',
      receivedAt: '2026-01-01',
    }, 'hold', 'Recall test').subscribe((result) => {
      response = result;
    });

    const request = http.expectOne('/api/v1/inventory/recall/lot/lot-1/hold');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ reason: 'Recall test' });
    request.flush({ message: 'Success', data: { isOnHold: true } });
    expect(response).toEqual({ isOnHold: true });
  });
});
