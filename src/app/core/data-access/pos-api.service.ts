import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  CursorPageResponse,
  CheckoutRequest,
  PageResponse,
  Product,
  ProductBarcodeAlias,
  ProductRequest,
  Sale,
  SplitBillCheckoutRequest,
  SplitBillCheckoutResponse,
  SaleReturnSummary,
  User,
  UserCreateRequest,
  UserRole,
  UserRoleCreateRequest,
  UserRoleUpdateRequest,
  UserUpdateRequest,
} from '../../shared/models/pos.models';
import {
  CustomerAccountProfile,
  CustomerAddress,
  CustomerLoyaltyHistory,
  CustomerOrderDraft,
  CustomerOrderSchedule,
  CustomerStoreCreditHistory,
  UserBranchAccessHistory,
  UserBranchPermission,
  BranchPermissionAction,
} from '../../shared/models/identity.models';
import { PosRepository } from '../../features/pos/domain/pos-repository';

interface ApiEnvelope<T> { message?: string; data: T; }

type ApiProduct = Omit<Product, 'salePrice' | 'costPrice'> & {
  salePrice: number | string;
  costPrice?: number | string | null;
};

type ApiProductList =
  | PageResponse<ApiProduct>
  | {
      products: ApiProduct[];
      pagination: PageResponse<ApiProduct>['pagination'] & { pages?: number };
    };

type ApiProductResponse = ApiProduct | { product: ApiProduct };

function normalizeProduct(product: ApiProduct): Product {
  const { costPrice, ...productData } = product;
  return {
    ...productData,
    salePrice: Number(product.salePrice),
    stock: Number(product.stock ?? 0),
    ...(costPrice == null ? {} : { costPrice: Number(costPrice) }),
  };
}

function normalizeProductResponse(response: ApiProductResponse): Product {
  return normalizeProduct('product' in response ? response.product : response);
}

type ApiUser = Omit<User, 'role'> & { role: string };
type ApiUserList =
  | PageResponse<ApiUser>
  | { users: ApiUser[]; pagination: PageResponse<ApiUser>['pagination'] };
type ApiUserResponse = ApiUser | { user: ApiUser };

function normalizeUser(user: ApiUser): User {
  return { ...user, role: user.role === 'kasir' ? 'cashier' : user.role };
}

function normalizeUserResponse(response: ApiUserResponse): User {
  return normalizeUser('user' in response ? response.user : response);
}

@Injectable({ providedIn: 'root' })
export class PosApiService implements PosRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  getProducts(
    query: {
      page?: number;
      limit?: number;
      search?: string;
      warehouseId?: string;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
      productType?: 'product' | 'variant';
    } = {},
  ): Observable<PageResponse<Product>> {
    let params = new HttpParams()
      .set('page', query.page ?? 1)
      .set('limit', query.limit ?? 5);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    if (query.warehouseId) params = params.set('warehouseId', query.warehouseId);
    if (query.sortBy) params = params.set('sortBy', query.sortBy);
    if (query.sortOrder) params = params.set('sortOrder', query.sortOrder);
    if (query.productType) params = params.set('productType', query.productType);
    return this.http
      .get<ApiProductList>(`${this.baseUrl}/products`, { params })
      .pipe(
        map((response) => {
          const data = 'data' in response ? response.data : response.products;
          return { data: data.map(normalizeProduct), pagination: response.pagination };
        }),
      );
  }

  getProductCursorPage(query: {
    cursor?: string;
    limit?: number;
    search?: string;
    warehouseId?: string;
  }): Observable<CursorPageResponse<Product>> {
    let params = new HttpParams()
      .set('cursorMode', true)
      .set('limit', query.limit ?? 30);
    if (query.cursor) params = params.set('cursor', query.cursor);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    if (query.warehouseId) params = params.set('warehouseId', query.warehouseId);
    return this.http.get<CursorPageResponse<ApiProduct>>(`${this.baseUrl}/products`, { params })
      .pipe(map((response) => ({ ...response, data: response.data.map(normalizeProduct) })));
  }

  createProduct(request: ProductRequest): Observable<Product> {
    return this.http
      .post<ApiProductResponse>(`${this.baseUrl}/products`, request)
      .pipe(map(normalizeProductResponse));
  }

  previewProductImport(skus: string[]): Observable<{ existingSkus: Array<{ id: string; sku: string }> }> {
    return this.http.post<{ existingSkus: Array<{ id: string; sku: string }> }>(
      `${this.baseUrl}/products/import-preview`,
      { skus },
    );
  }

  updateProduct(id: string, request: Omit<ProductRequest, 'stock'>): Observable<Product> {
    return this.http
      .patch<ApiProductResponse>(`${this.baseUrl}/products/${id}`, request)
      .pipe(map(normalizeProductResponse));
  }

  getProductBarcodeAliases(id: string): Observable<ProductBarcodeAlias[]> {
    return this.http
      .get<{ data: ProductBarcodeAlias[] }>(`${this.baseUrl}/products/${id}/barcode-aliases`)
      .pipe(map((response) => response.data));
  }

  createProductBarcodeAlias(
    id: string,
    request: { barcode: string; label?: string },
  ): Observable<ProductBarcodeAlias> {
    return this.http
      .post<{ data: ProductBarcodeAlias }>(`${this.baseUrl}/products/${id}/barcode-aliases`, request)
      .pipe(map((response) => response.data));
  }

  deactivateProductBarcodeAlias(id: string, aliasId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/products/${id}/barcode-aliases/${aliasId}`);
  }

  changeProductStock(id: string, adjustment: number): Observable<Product> {
    return this.http
      .post<ApiProductResponse>(`${this.baseUrl}/products/${id}/stock`, { adjustment })
      .pipe(map(normalizeProductResponse));
  }

  deleteProduct(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/products/${id}`);
  }

  uploadProductImage(id: string, image: File): Observable<Product> {
    const body = new FormData();
    body.append('image', image);
    return this.http
      .post<ApiProductResponse>(`${this.baseUrl}/products/${id}/image`, body)
      .pipe(map(normalizeProductResponse));
  }

  createUser(request: UserCreateRequest): Observable<User> {
    return this.http
      .post<ApiUserResponse>(`${this.baseUrl}/users`, {
        ...request,
        role: request.role === 'cashier' ? 'kasir' : request.role,
      })
      .pipe(map(normalizeUserResponse));
  }

  createSalesman(request: Omit<UserCreateRequest, 'role'>): Observable<User> {
    return this.http
      .post<ApiUser>(`${this.baseUrl}/salesmen`, request)
      .pipe(map(normalizeUser));
  }

  getUsers(query: {
    page?: number;
    limit?: number;
    search?: string;
    role?: User['role'];
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  } = {}): Observable<PageResponse<User>> {
    let params = new HttpParams()
      .set('page', query.page ?? 1)
      .set('limit', query.limit ?? 5)
      .set('search', query.search?.trim() ?? '');
    if (query.sortBy) params = params.set('sortBy', query.sortBy);
    if (query.sortOrder) params = params.set('sortOrder', query.sortOrder);
    if (query.role) params = params.set('role', query.role === 'cashier' ? 'kasir' : query.role);
    return this.http
      .get<ApiUserList>(`${this.baseUrl}/users`, { params })
      .pipe(
        map((page) => ({
          data: ('data' in page ? page.data : page.users).map(normalizeUser),
          pagination: page.pagination,
        })),
      );
  }

  getSalesmen(
    query: { page?: number; limit?: number; search?: string; sortBy?: string; sortOrder?: 'asc' | 'desc' } = {},
  ): Observable<PageResponse<User>> {
    return this.http
      .post<PageResponse<ApiUser>>(`${this.baseUrl}/salesmen/q`, {
        page: query.page ?? 1,
        limit: query.limit ?? 5,
        search: query.search?.trim() ?? '',
        ...(query.sortBy ? { sortBy: query.sortBy } : {}),
        ...(query.sortOrder ? { sortOrder: query.sortOrder } : {}),
      })
      .pipe(
        map((page) => ({
          ...page,
          data: page.data.map(normalizeUser),
        })),
      );
  }

  updateUser(id: string, request: UserUpdateRequest): Observable<User> {
    const body = request.role
      ? { ...request, role: request.role === 'cashier' ? 'kasir' : request.role }
      : request;
    return this.http
      .patch<ApiUserResponse>(`${this.baseUrl}/users/${id}`, body)
      .pipe(map(normalizeUserResponse));
  }

  getUserBranchAccessHistory(id: string): Observable<UserBranchAccessHistory[]> {
    return this.http
      .get<UserBranchAccessHistory[]>(`${this.baseUrl}/users/${id}/branch-access-history`);
  }

  getUserBranchPermissions(id: string): Observable<UserBranchPermission[]> {
    return this.http
      .get<{ data: UserBranchPermission[] }>(`${this.baseUrl}/users/${id}/branch-permissions`)
      .pipe(map((response) => response.data));
  }

  replaceUserBranchPermissions(id: string, request: {
    branches: Array<{ branchId: string; actions: BranchPermissionAction[] }>;
    changeReason: string;
  }): Observable<UserBranchPermission[]> {
    return this.http
      .put<{ data: UserBranchPermission[] }>(`${this.baseUrl}/users/${id}/branch-permissions`, request)
      .pipe(map((response) => response.data));
  }

  updateSalesman(id: string, request: Omit<UserUpdateRequest, 'role'>): Observable<User> {
    return this.http
      .patch<ApiUser>(`${this.baseUrl}/salesmen/${id}`, request)
      .pipe(map(normalizeUser));
  }

  uploadSalesmanImage(id: string, image: File): Observable<User> {
    const body = new FormData();
    body.append('image', image);
    return this.http
      .post<ApiUser>(`${this.baseUrl}/salesmen/${id}/image`, body)
      .pipe(map(normalizeUser));
  }

  removeSalesmanImage(id: string): Observable<User> {
    return this.http
      .delete<ApiUser>(`${this.baseUrl}/salesmen/${id}/image`)
      .pipe(map(normalizeUser));
  }

  deactivateUser(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/users/${id}`);
  }

  resetUserAccess(
    id: string,
    request: { password: string; restoreAccount: boolean },
  ): Observable<{ userId: string; active: boolean; sessionsRevoked: number }> {
    return this.http
      .post<{ data: { userId: string; active: boolean; sessionsRevoked: number } }>(
        `${this.baseUrl}/users/${id}/reset-access`,
        request,
      )
      .pipe(map((response) => response.data));
  }

  deactivateSalesman(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/salesmen/${id}`);
  }

  getUserRoles(): Observable<UserRole[]> {
    return this.http.get<UserRole[] | ApiEnvelope<UserRole[]>>(`${this.baseUrl}/user-roles`)
      .pipe(map((response) => Array.isArray(response) ? response : response.data));
  }

  createUserRole(request: UserRoleCreateRequest): Observable<UserRole> {
    return this.http.post<UserRole | ApiEnvelope<UserRole>>(`${this.baseUrl}/user-roles`, request)
      .pipe(map((response) => 'data' in response ? response.data : response));
  }

  updateUserRole(id: string, request: UserRoleUpdateRequest): Observable<UserRole> {
    return this.http.patch<UserRole | ApiEnvelope<UserRole>>(`${this.baseUrl}/user-roles/${id}`, request)
      .pipe(map((response) => 'data' in response ? response.data : response));
  }

  checkout(request: CheckoutRequest, idempotencyKey = crypto.randomUUID()): Observable<Sale> {
    return this.http.post<Sale>(`${this.baseUrl}/sales`, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }


  checkoutSplitBill(request: SplitBillCheckoutRequest, idempotencyKey = crypto.randomUUID()): Observable<SplitBillCheckoutResponse> {
    return this.http.post<SplitBillCheckoutResponse>(`${this.baseUrl}/sales/split-bill`, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }

  getSale(id: string): Observable<Sale> {
    return this.http.get<Sale>(`${this.baseUrl}/sales/${id}`);
  }

  getMySales(query: { page?: number; limit?: number; status?: Sale['status'] } = {}): Observable<PageResponse<Sale>> {
    let params = new HttpParams()
      .set('page', query.page ?? 1)
      .set('limit', query.limit ?? 20);
    if (query.status) params = params.set('status', query.status);
    return this.http.get<PageResponse<Sale>>(`${this.baseUrl}/sales/mine`, { params });
  }

  getMyCustomerProfile(): Observable<CustomerAccountProfile> {
    return this.http.get<CustomerAccountProfile>(`${this.baseUrl}/customers/me`);
  }

  getMyAddresses(): Observable<CustomerAddress[]> {
    return this.http.get<CustomerAddress[]>(`${this.baseUrl}/customers/me/addresses`);
  }

  createMyAddress(input: Omit<CustomerAddress, 'id' | 'createdAt' | 'updatedAt'>): Observable<CustomerAddress> {
    return this.http.post<CustomerAddress>(`${this.baseUrl}/customers/me/addresses`, input);
  }

  updateMyAddress(id: string, input: Partial<Omit<CustomerAddress, 'id' | 'createdAt' | 'updatedAt'>>): Observable<CustomerAddress> {
    return this.http.patch<CustomerAddress>(`${this.baseUrl}/customers/me/addresses/${id}`, input);
  }

  deleteMyAddress(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`${this.baseUrl}/customers/me/addresses/${id}`);
  }

  getMyStoreCreditHistory(): Observable<CustomerStoreCreditHistory> {
    return this.http.get<CustomerStoreCreditHistory>(`${this.baseUrl}/customers/me/store-credit`);
  }

  getMyLoyaltyHistory(): Observable<CustomerLoyaltyHistory> {
    return this.http.get<CustomerLoyaltyHistory>(`${this.baseUrl}/customers/me/loyalty`);
  }

  getMyOrderSchedules(): Observable<CustomerOrderSchedule[]> {
    return this.http.get<CustomerOrderSchedule[]>(`${this.baseUrl}/customers/me/order-schedules`);
  }

  getMyOrderDrafts(): Observable<CustomerOrderDraft[]> {
    return this.http.get<CustomerOrderDraft[]>(`${this.baseUrl}/customers/me/order-drafts`);
  }

  reviewMyOrderDraft(id: string): Observable<CustomerOrderDraft> {
    return this.http.patch<CustomerOrderDraft>(`${this.baseUrl}/customers/me/order-drafts/${id}/review`, {});
  }

  createMyOrderSchedule(request: {
    saleId: string;
    name: string;
    frequency: CustomerOrderSchedule['frequency'];
    intervalCount: number;
  }): Observable<CustomerOrderSchedule> {
    return this.http.post<CustomerOrderSchedule>(`${this.baseUrl}/customers/me/order-schedules`, request);
  }

  setMyOrderScheduleActive(id: string, active: boolean): Observable<CustomerOrderSchedule> {
    return this.http.patch<CustomerOrderSchedule>(
      `${this.baseUrl}/customers/me/order-schedules/${id}`,
      { active },
    );
  }

  getMySalesReturns(): Observable<PageResponse<SaleReturnSummary>> {
    return this.http.get<PageResponse<SaleReturnSummary>>(`${this.baseUrl}/sales-returns/mine`);
  }

  getDailyReport(date: string): Observable<{ transactions: number; grossTotal: number }> {
    return this.http.get<{ transactionCount: number; revenue: number | string }>(
      `${this.baseUrl}/reports/daily`,
      {
        params: new HttpParams().set('date', date),
      },
    ).pipe(
      map((report) => ({
        transactions: Number(report.transactionCount),
        grossTotal: Number(report.revenue),
      })),
    );
  }
}
