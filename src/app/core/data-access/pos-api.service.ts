import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  CheckoutRequest,
  PageResponse,
  Product,
  ProductRequest,
  Sale,
  User,
  UserCreateRequest,
  UserRole,
  UserRoleCreateRequest,
  UserRoleUpdateRequest,
  UserUpdateRequest,
} from '../../shared/models/pos.models';
import { PosRepository } from '../../features/pos/domain/pos-repository';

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
    } = {},
  ): Observable<PageResponse<Product>> {
    let params = new HttpParams()
      .set('page', query.page ?? 1)
      .set('limit', query.limit ?? 5);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    if (query.warehouseId) params = params.set('warehouseId', query.warehouseId);
    if (query.sortBy) params = params.set('sortBy', query.sortBy);
    if (query.sortOrder) params = params.set('sortOrder', query.sortOrder);
    return this.http
      .get<ApiProductList>(`${this.baseUrl}/products`, { params })
      .pipe(
        map((response) => {
          const data = 'data' in response ? response.data : response.products;
          return { data: data.map(normalizeProduct), pagination: response.pagination };
        }),
      );
  }

  createProduct(request: ProductRequest): Observable<Product> {
    return this.http
      .post<ApiProductResponse>(`${this.baseUrl}/products`, request)
      .pipe(map(normalizeProductResponse));
  }

  updateProduct(id: string, request: Omit<ProductRequest, 'stock'>): Observable<Product> {
    return this.http
      .patch<ApiProductResponse>(`${this.baseUrl}/products/${id}`, request)
      .pipe(map(normalizeProductResponse));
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

  deactivateSalesman(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/salesmen/${id}`);
  }

  getUserRoles(): Observable<UserRole[]> {
    return this.http.get<UserRole[]>(`${this.baseUrl}/user-roles`);
  }

  createUserRole(request: UserRoleCreateRequest): Observable<UserRole> {
    return this.http.post<UserRole>(`${this.baseUrl}/user-roles`, request);
  }

  updateUserRole(id: string, request: UserRoleUpdateRequest): Observable<UserRole> {
    return this.http.patch<UserRole>(`${this.baseUrl}/user-roles/${id}`, request);
  }

  checkout(request: CheckoutRequest, idempotencyKey = crypto.randomUUID()): Observable<Sale> {
    return this.http.post<Sale>(`${this.baseUrl}/sales`, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }

  getDailyReport(date: string): Observable<{ transactions: number; grossTotal: number }> {
    return this.http.get<{ transactions: number; grossTotal: number }>(
      `${this.baseUrl}/reports/daily`,
      {
        params: new HttpParams().set('date', date),
      },
    );
  }
}
