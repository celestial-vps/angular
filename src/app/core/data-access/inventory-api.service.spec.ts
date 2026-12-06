import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { InventoryApiService } from './inventory-api.service';

describe('InventoryApiService', () => {
  let api: InventoryApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(InventoryApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads active warehouses available for POS transactions', () => {
    let response: unknown;
    api.getPosWarehouses().subscribe((result) => {
      response = result;
    });

    const request = http.expectOne('/api/v1/inventory/pos/warehouses');
    expect(request.request.method).toBe('GET');
    request.flush({
      message: 'Success',
      data: [{ id: 'warehouse-1', name: 'Gudang Utama', isPosDefault: true, locations: [] }],
    });

    expect(response).toEqual([
      { id: 'warehouse-1', name: 'Gudang Utama', isPosDefault: true, locations: [] },
    ]);
  });

  it('unwraps the paginated stock response', () => {
    let response: unknown;
    api.getBalances({ page: 2, limit: 25, search: 'coffee' }).subscribe((result) => {
      response = result;
    });

    const request = http.expectOne('/api/v1/inventory/balances?page=2&limit=25&search=coffee');
    expect(request.request.method).toBe('GET');
    request.flush({
      message: 'Success',
      data: {
        data: [{ id: 'balance-1', sku: 'COF-1', onHand: '8.000' }],
        pagination: { page: 2, limit: 25, total: 1 },
      },
    });

    expect(response).toEqual({
      data: [{ id: 'balance-1', sku: 'COF-1', onHand: '8.000' }],
      pagination: { page: 2, limit: 25, total: 1 },
    });
  });

  it('loads paginated restock alerts for a warehouse', () => {
    let response: unknown;
    api.getReorderAlerts({
      page: 2,
      limit: 20,
      warehouseId: 'warehouse-1',
    }).subscribe((result) => {
      response = result;
    });

    const request = http.expectOne(
      '/api/v1/inventory/reorder-alerts?page=2&limit=20&warehouseId=warehouse-1',
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      message: 'Success',
      data: {
        data: [{
          itemType: 'product',
          itemId: 'product-1',
          sku: 'SKU-1',
          available: 2,
          reorderPoint: 5,
          suggestedQuantity: 3,
        }],
        pagination: { page: 2, limit: 20, total: 25 },
      },
    });

    expect(response).toEqual(expect.objectContaining({
      pagination: { page: 2, limit: 20, total: 25 },
    }));
  });

  it('sends serial and batch receipt details to the inventory ledger endpoint', () => {
    api.receive({
      locationId: 'location-1',
      reference: 'RCV-1',
      lines: [{
        itemType: 'product',
        itemId: 'product-1',
        quantity: '2',
        unitCost: '250',
        lotNumber: 'LOT-1',
        expiryDate: '2027-01-31',
        serialNumbers: [],
      }],
    }).subscribe();

    const request = http.expectOne('/api/v1/inventory/receipts');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.lines[0]).toEqual(expect.objectContaining({
      lotNumber: 'LOT-1',
      expiryDate: '2027-01-31',
      quantity: '2',
    }));
    request.flush({ message: 'Success', data: { eventId: 'event-1' } });
  });

  it('requests the filtered historical report and normalizes decimal fields', () => {
    let response: unknown;
    api.getHistoryReport({
      from: '2026-02-01',
      to: '2026-02-28',
      page: 2,
      limit: 20,
      search: 'Coffee',
      warehouseId: 'warehouse-1',
      deadStockDays: 60,
    }).subscribe((result) => {
      response = result;
    });

    const request = http.expectOne(
      '/api/v1/inventory/reports/history?from=2026-02-01&to=2026-02-28&page=2&limit=20&search=Coffee&warehouseId=warehouse-1&deadStockDays=60',
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      message: 'Success',
      data: {
        from: '2026-02-01',
        to: '2026-02-28',
        deadStockDays: 60,
        summary: {
          totalItems: 1,
          totalValue: '250.00',
          totalCostOfGoodsSold: '100.00',
          averageInventoryValue: '200.00',
          turnoverRatio: '0.50',
          deadStockValue: '0.00',
          deadStockItems: 0,
        },
        data: [{
          itemType: 'product',
          itemId: 'item-1',
          itemName: 'Coffee',
          sku: 'COFFEE-1',
          unit: 'pcs',
          warehouseId: 'warehouse-1',
          warehouseName: 'Main',
          locationId: 'location-1',
          locationName: 'A-1',
          openingQuantity: '3.000',
          openingValue: '150.00',
          closingQuantity: '5.000',
          closingValue: '250.00',
          costOfGoodsSold: '100.00',
          averageInventoryValue: '200.00',
          turnoverRatio: '0.50',
          daysSinceLastMovement: 2,
          lastMovementAt: '2026-02-26T00:00:00.000Z',
          age0To30Quantity: '2.000',
          age31To90Quantity: '3.000',
          ageOver90Quantity: '0.000',
          untrackedAgeQuantity: '0.000',
          isDeadStock: false,
        }],
        pagination: { page: 2, limit: 20, total: 1 },
      },
    });

    expect((response as { summary: { totalValue: number } }).summary.totalValue).toBe(250);
    expect((response as { data: Array<{ closingQuantity: number }> }).data[0].closingQuantity).toBe(5);
  });

  it('normalizes operational inventory metrics', () => {
    let response: unknown;
    api.getOperationsMetrics().subscribe((metrics) => {
      response = metrics;
    });

    const request = http.expectOne('/api/v1/inventory/operations-metrics');
    expect(request.request.method).toBe('GET');
    request.flush({
      message: 'Success',
      data: {
        pendingApprovals: 2,
        draftStocktakes: 1,
        expiredLots: 3,
        expiringLots: 4,
        inventoryValue: '1250.50',
        measuredAt: '2026-02-28T00:00:00.000Z',
      },
    });
    expect((response as { inventoryValue: number }).inventoryValue).toBe(1250.5);
  });
});
