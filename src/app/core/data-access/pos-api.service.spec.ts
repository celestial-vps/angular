import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { CheckoutRequest, Sale } from '../../shared/models/pos.models';
import { PosApiService } from './pos-api.service';

describe('PosApiService', () => {
  let api: PosApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(PosApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the backend search query and normalizes product data', () => {
    let response: unknown;
    api.getProducts({
      search: 'kopi',
      limit: 30,
      warehouseId: '550e8400-e29b-41d4-a716-446655440099',
      sortBy: 'salePrice',
      sortOrder: 'desc',
    }).subscribe((value) => (response = value));
    const request = http.expectOne(
      (pending) =>
        pending.url === '/api/v1/products' &&
        pending.params.get('search') === 'kopi' &&
        pending.params.get('limit') === '30' &&
        pending.params.get('warehouseId') === '550e8400-e29b-41d4-a716-446655440099' &&
        pending.params.get('sortBy') === 'salePrice' &&
        pending.params.get('sortOrder') === 'desc' &&
        !pending.params.has('q'),
    );
    request.flush({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440011',
          name: 'Kopi Arabika',
          sku: 'KOPI-250',
          category: 'Minuman',
          salePrice: '25000.00',
          costPrice: '15000.00',
          stock: 12,
          unit: 'pcs',
          active: true,
          imageUrl: '/uploads/kopi.jpg',
        },
      ],
      pagination: { page: 1, limit: 30, total: 1 },
    });

    expect(response).toEqual({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440011',
          name: 'Kopi Arabika',
          sku: 'KOPI-250',
          category: 'Minuman',
          salePrice: 25000,
          costPrice: 15000,
          stock: 12,
          unit: 'pcs',
          active: true,
          imageUrl: '/uploads/kopi.jpg',
        },
      ],
      pagination: { page: 1, limit: 30, total: 1 },
    });
  });

  it('preflights all import SKUs before the product importer starts saving rows', () => {
    let response: unknown;
    api.previewProductImport(['SKU-1', 'SKU-2']).subscribe((result) => (response = result));
    const request = http.expectOne({
      method: 'POST',
      url: '/api/v1/products/import-preview',
    });
    expect(request.request.body).toEqual({ skus: ['SKU-1', 'SKU-2'] });
    request.flush({ message: 'Success', data: { existingSkus: [{ id: 'existing-id', sku: 'SKU-2' }] } });
    expect(response).toEqual({ existingSkus: [{ id: 'existing-id', sku: 'SKU-2' }] });
  });

  it('loads the signed-in customer loyalty balance and ledger', () => {
    let response: unknown;
    api.getMyLoyaltyHistory().subscribe((value) => (response = value));
    const request = http.expectOne('/api/v1/customers/me/loyalty');
    request.flush({
      message: 'Success',
      data: {
        balance: 28,
        membershipTier: 'silver',
        transactions: [{
          id: 'ledger-1',
          transactionType: 'earn',
          points: 28,
          description: 'Earned from POS sale sale-1',
          saleId: 'sale-1',
          createdAt: '2026-01-01T00:00:00.000Z',
        }],
      },
    });

    expect(response).toEqual({
      balance: 28,
      membershipTier: 'silver',
      transactions: [{
        id: 'ledger-1',
        transactionType: 'earn',
        points: 28,
        description: 'Earned from POS sale sale-1',
        saleId: 'sale-1',
        createdAt: '2026-01-01T00:00:00.000Z',
      }],
    });
  });

  it('creates a recurring-order reminder from a paid customer sale', () => {
    let response: unknown;
    api.createMyOrderSchedule({
      saleId: 'sale-1',
      name: 'Monthly order',
      frequency: 'monthly',
      intervalCount: 1,
    }).subscribe((value) => (response = value));
    const request = http.expectOne({
      method: 'POST',
      url: '/api/v1/customers/me/order-schedules',
    });
    expect(request.request.body).toEqual({
      saleId: 'sale-1',
      name: 'Monthly order',
      frequency: 'monthly',
      intervalCount: 1,
    });
    request.flush({
      message: 'Success',
      data: {
        id: 'schedule-1',
        name: 'Monthly order',
        frequency: 'monthly',
        intervalCount: 1,
        items: [{ productId: 'product-1', quantity: 2 }],
        active: true,
        nextRunAt: '2026-12-31T12:00:00.000Z',
      },
    });
    expect(response).toEqual({
      id: 'schedule-1',
      name: 'Monthly order',
      frequency: 'monthly',
      intervalCount: 1,
      items: [{ productId: 'product-1', quantity: 2 }],
      active: true,
      nextRunAt: '2026-12-31T12:00:00.000Z',
    });
  });

  it('normalizes Nest product and user list response shapes', () => {
    let products: unknown;
    api.getProducts().subscribe((response) => (products = response));
    http.expectOne('/api/v1/products?page=1&limit=5').flush({
      products: [
        {
          id: '550e8400-e29b-41d4-a716-446655440012',
          name: 'Teh',
          sku: 'TEH-01',
          category: 'Minuman',
          salePrice: '5000.00',
          costPrice: '2500.00',
          stock: 8,
          unit: 'pcs',
          active: true,
          imageUrl: null,
        },
      ],
      pagination: { page: 1, limit: 5, total: 1, pages: 1 },
    });

    expect(products).toEqual({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440012',
          name: 'Teh',
          sku: 'TEH-01',
          category: 'Minuman',
          salePrice: 5000,
          costPrice: 2500,
          stock: 8,
          unit: 'pcs',
          active: true,
          imageUrl: null,
        },
      ],
      pagination: { page: 1, limit: 5, total: 1, pages: 1 },
    });

    let users: unknown;
    api.getUsers().subscribe((response) => (users = response));
    http.expectOne('/api/v1/users?page=1&limit=5&search=').flush({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440013',
          name: 'Sari',
          email: 'sari@example.test',
          role: 'kasir',
          active: true,
        },
      ],
      pagination: { page: 1, limit: 5, total: 1, pages: 1 },
    });

    expect(users).toEqual({
      data: [{
        id: '550e8400-e29b-41d4-a716-446655440013',
        name: 'Sari',
        email: 'sari@example.test',
        role: 'cashier',
        active: true,
      }],
      pagination: { page: 1, limit: 5, total: 1, pages: 1 },
    });
  });

  it('normalizes the legacy users list response shape', () => {
    let users: unknown;
    api.getUsers().subscribe((response) => (users = response));
    http.expectOne('/api/v1/users?page=1&limit=5&search=').flush({
      users: [
        {
          id: '550e8400-e29b-41d4-a716-446655440014',
          name: 'Budi',
          email: 'budi@example.test',
          role: 'kasir',
          active: true,
        },
      ],
      pagination: { page: 1, limit: 5, total: 1, pages: 1 },
    });

    expect(users).toEqual({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440014',
          name: 'Budi',
          email: 'budi@example.test',
          role: 'cashier',
          active: true,
        },
      ],
      pagination: { page: 1, limit: 5, total: 1, pages: 1 },
    });
  });

  it('sends the backend sale payload and an idempotency key', () => {
    const requestBody: CheckoutRequest = {
      items: [{ productId: '550e8400-e29b-41d4-a716-446655440011', quantity: 1 }],
      warehouseId: '550e8400-e29b-41d4-a716-446655440099',
      discount: { type: 'amount', value: '0' },
      taxRate: '0',
      amountPaid: '25000',
    };
    let sale: Sale | undefined;
    api.checkout(requestBody).subscribe((response) => (sale = response));

    const request = http.expectOne({ method: 'POST', url: '/api/v1/sales' });
    expect(request.request.body).toEqual(requestBody);
    expect(request.request.headers.get('Idempotency-Key')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    const saleResponse: Sale = {
      id: '550e8400-e29b-41d4-a716-446655440021',
      status: 'waiting',
      paymentUrl: null,
      subtotal: '25000.00',
      discountAmount: '0.00',
      taxAmount: '0.00',
      total: '25000.00',
      amountPaid: '25000.00',
      changeDue: '0.00',
      items: [],
      createdAt: '2026-11-27T00:00:00.000Z',
    };
    request.flush({ message: 'Success', data: saleResponse });

    expect(sale).toEqual(saleResponse);
  });

  it('filters users with backend role codes and normalizes kasir to cashier', () => {
    let users: unknown;
    api.getUsers({ role: 'cashier', sortBy: 'role', sortOrder: 'asc' }).subscribe((response) => (users = response));
    const request = http.expectOne(
      (pending) =>
        pending.url === '/api/v1/users' &&
        pending.params.get('role') === 'kasir' &&
        pending.params.get('sortBy') === 'role' &&
        pending.params.get('sortOrder') === 'asc' &&
        pending.params.get('limit') === '5',
    );
    request.flush({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440018',
          name: 'Sari Kasir',
          email: 'sari@example.test',
          role: 'kasir',
          active: true,
        },
      ],
      pagination: { page: 1, limit: 5, total: 1, pages: 1 },
    });

    expect(users).toEqual({
      data: [{
        id: '550e8400-e29b-41d4-a716-446655440018',
        name: 'Sari Kasir',
        email: 'sari@example.test',
        role: 'cashier',
        active: true,
      }],
      pagination: { page: 1, limit: 5, total: 1, pages: 1 },
    });
  });

  it('uses the dedicated paginated salesman query and CRUD endpoints', () => {
    let salesmen: unknown;
    api.getSalesmen({ sortBy: 'name', sortOrder: 'desc' }).subscribe((response) => (salesmen = response));
    const queryRequest = http.expectOne({ method: 'POST', url: '/api/v1/salesmen/q' });
    expect(queryRequest.request.body).toEqual({
      page: 1,
      limit: 5,
      search: '',
      sortBy: 'name',
      sortOrder: 'desc',
    });
    queryRequest.flush({
        data: [
          {
            id: '550e8400-e29b-41d4-a716-446655440030',
            name: 'Sari Sales',
            email: 'sari.sales@example.test',
            role: 'salesman',
            active: true,
          },
        ],
        pagination: { page: 1, limit: 5, total: 1 },
      });

    expect(salesmen).toEqual({
      data: [
        {
          id: '550e8400-e29b-41d4-a716-446655440030',
          name: 'Sari Sales',
          email: 'sari.sales@example.test',
          role: 'salesman',
          active: true,
        },
      ],
      pagination: { page: 1, limit: 5, total: 1 },
    });

    api
      .createSalesman({
        name: 'Budi Sales',
        email: 'budi.sales@example.test',
        password: 'a-secure-password',
      })
      .subscribe();
    const createRequest = http.expectOne({ method: 'POST', url: '/api/v1/salesmen' });
    expect(createRequest.request.body).toEqual({
      name: 'Budi Sales',
      email: 'budi.sales@example.test',
      password: 'a-secure-password',
    });
    createRequest.flush({
      message: 'Success',
      data: {
        id: '550e8400-e29b-41d4-a716-446655440031',
        name: 'Budi Sales',
        email: 'budi.sales@example.test',
        role: 'salesman',
        active: true,
      },
    });

    api.updateSalesman('550e8400-e29b-41d4-a716-446655440031', { name: 'Budi Sales 2' }).subscribe();
    const updateRequest = http.expectOne({
      method: 'PATCH',
      url: '/api/v1/salesmen/550e8400-e29b-41d4-a716-446655440031',
    });
    expect(updateRequest.request.body).toEqual({ name: 'Budi Sales 2' });
    updateRequest.flush({
      message: 'Success',
      data: {
        id: '550e8400-e29b-41d4-a716-446655440031',
        name: 'Budi Sales 2',
        email: 'budi.sales@example.test',
        role: 'salesman',
        active: true,
      },
    });

    api.deactivateSalesman('550e8400-e29b-41d4-a716-446655440031').subscribe();
    http
      .expectOne({
        method: 'DELETE',
        url: '/api/v1/salesmen/550e8400-e29b-41d4-a716-446655440031',
      })
      .flush({
        message: 'Success',
        data: {
          id: '550e8400-e29b-41d4-a716-446655440031',
          name: 'Budi Sales 2',
          email: 'budi.sales@example.test',
          role: 'salesman',
          active: false,
        },
      });
  });

  it('uploads and removes a salesman image using the Image relation endpoints', () => {
    const image = new File(['image-bytes'], 'salesman.png', { type: 'image/png' });
    let updatedUser: unknown;
    api.uploadSalesmanImage('salesman-1', image).subscribe((user) => (updatedUser = user));

    const uploadRequest = http.expectOne({
      method: 'POST',
      url: '/api/v1/salesmen/salesman-1/image',
    });
    expect(uploadRequest.request.body).toBeInstanceOf(FormData);
    expect((uploadRequest.request.body as FormData).get('image')).toBe(image);
    uploadRequest.flush({
      id: 'salesman-1',
      name: 'Sari Sales',
      email: 'sari.sales@example.test',
      role: 'salesman',
      imageId: 'image-1',
      imageUrl: '/uploads/erp/salesman.png',
      active: true,
    });
    expect(updatedUser).toMatchObject({
      imageId: 'image-1',
      imageUrl: '/uploads/erp/salesman.png',
    });

    api.removeSalesmanImage('salesman-1').subscribe();
    const removeRequest = http.expectOne({
      method: 'DELETE',
      url: '/api/v1/salesmen/salesman-1/image',
    });
    removeRequest.flush({
      id: 'salesman-1',
      name: 'Sari Sales',
      email: 'sari.sales@example.test',
      role: 'salesman',
      imageId: null,
      imageUrl: null,
      active: true,
    });
  });

  it('loads customer-owned orders and return history from the portal endpoints', () => {
    let orders: unknown;
    api.getMySales({ page: 2, limit: 10, status: 'waiting' }).subscribe((response) => (orders = response));
    const ordersRequest = http.expectOne(
      (pending) =>
        pending.url === '/api/v1/sales/mine' &&
        pending.params.get('page') === '2' &&
        pending.params.get('limit') === '10' &&
        pending.params.get('status') === 'waiting',
    );
    ordersRequest.flush({
      data: [{ id: 'sale-1', status: 'waiting', items: [] }],
      pagination: { page: 2, limit: 10, total: 1 },
    });
    expect(orders).toEqual({
      data: [{ id: 'sale-1', status: 'waiting', items: [] }],
      pagination: { page: 2, limit: 10, total: 1 },
    });

    let returns: unknown;
    api.getMySalesReturns().subscribe((response) => (returns = response));
    http.expectOne({ method: 'GET', url: '/api/v1/sales-returns/mine' }).flush({
      message: 'Success',
      data: { data: [], pagination: { page: 1, limit: 20, total: 0 } },
    });
    expect(returns).toEqual({ data: [], pagination: { page: 1, limit: 20, total: 0 } });
  });
});
