import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PurchaseRequest } from '../../features/admin/domain/models/purchase.models';
import { authInterceptor } from '../http/auth.interceptor';
import { PurchaseApiService } from './purchase-api.service';

describe('PurchaseApiService', () => {
  let api: PurchaseApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(PurchaseApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads one filtered page of purchases and normalizes numeric values', () => {
    let result: unknown;
    api.getPurchases({
      page: 2,
      limit: 10,
      search: 'INV-88',
      sortBy: 'total',
      sortOrder: 'asc',
    }).subscribe((page) => {
      result = page;
    });

    const request = http.expectOne({ method: 'POST', url: '/api/v1/purchases/q' });
    expect(request.request.body).toEqual({
      page: 2,
      limit: 10,
      search: 'INV-88',
      sortBy: 'total',
      sortOrder: 'asc',
    });
    request.flush({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440042',
          vendorId: '550e8400-e29b-41d4-a716-446655440041',
          vendorName: 'Pemasok Utama',
          purchaseDate: '2026-11-27',
          invoiceNumber: 'INV-88',
          total: '90000.00',
          notes: null,
          items: [],
          createdAt: '2026-11-27T00:00:00.000Z',
        },
      ],
      pagination: { page: 2, limit: 10, total: 11 },
    });

    expect(result).toEqual({
      data: [
        expect.objectContaining({
          id: '550e8400-e29b-41d4-a716-446655440042',
          total: 90000,
        }),
      ],
      pagination: { page: 2, limit: 10, total: 11 },
    });
  });

  it('sends purchase items as a single transaction and normalizes its result', () => {
    const purchaseRequest: PurchaseRequest = {
      vendorId: '550e8400-e29b-41d4-a716-446655440041',
      purchaseDate: '2026-11-27',
      invoiceNumber: 'INV-88',
      items: [
        {
          rawMaterialId: '550e8400-e29b-41d4-a716-446655440040',
          quantity: 2,
          unitCost: 45000,
        },
      ],
    };
    let result: unknown;
    api.createPurchase(purchaseRequest).subscribe((purchase) => (result = purchase));

    const request = http.expectOne({ method: 'POST', url: '/api/v1/purchases' });
    expect(request.request.body).toEqual(purchaseRequest);
    request.flush({
      message: 'Success',
      data: {
        id: '550e8400-e29b-41d4-a716-446655440042',
        vendorId: purchaseRequest.vendorId,
        vendorName: 'Pemasok Utama',
        purchaseDate: purchaseRequest.purchaseDate,
        invoiceNumber: 'INV-88',
        total: '90000.00',
        notes: null,
        items: [
          {
            id: '550e8400-e29b-41d4-a716-446655440043',
            rawMaterialId: purchaseRequest.items[0].rawMaterialId,
            quantity: '2.000',
            unitCost: '45000.00',
            materialName: 'Biji kopi',
            sku: 'BEAN-01',
            lineTotal: '90000.00',
          },
        ],
        createdAt: '2026-11-27T00:00:00.000Z',
      },
    });

    expect(result).toEqual(
      expect.objectContaining({
        total: 90000,
        items: [
          expect.objectContaining({
            quantity: 2,
            unitCost: 45000,
            lineTotal: 90000,
          }),
        ],
      }),
    );
  });
});
