import { Observable } from 'rxjs';
import { CursorPageResponse, PageResponse } from '../../../shared/models/pagination.models';
import {
  User,
  UserCreateRequest,
  UserRole,
  UserRoleCreateRequest,
  UserRoleUpdateRequest,
  UserUpdateRequest,
  UserBranchAccessHistory,
  UserBranchPermission,
  BranchPermissionAction,
} from '../../../shared/models/identity.models';
import { Product, ProductBarcodeAlias, ProductRequest } from '../../../shared/models/product.models';
import { CheckoutRequest, Sale, SplitBillCheckoutRequest, SplitBillCheckoutResponse } from '../../../shared/models/sales.models';

export interface PosRepository {
  getProducts(
    query?: {
      page?: number;
      limit?: number;
      search?: string;
      warehouseId?: string;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
      productType?: 'product' | 'variant';
    },
  ): Observable<PageResponse<Product>>;
  getProductCursorPage(query: {
    cursor?: string;
    limit?: number;
    search?: string;
    warehouseId?: string;
  }): Observable<CursorPageResponse<Product>>;
  previewProductImport(skus: string[]): Observable<{ existingSkus: Array<{ id: string; sku: string }> }>;
  createProduct(request: ProductRequest): Observable<Product>;
  updateProduct(id: string, request: Omit<ProductRequest, 'stock'>): Observable<Product>;
  getProductBarcodeAliases(id: string): Observable<ProductBarcodeAlias[]>;
  createProductBarcodeAlias(id: string, request: { barcode: string; label?: string }): Observable<ProductBarcodeAlias>;
  deactivateProductBarcodeAlias(id: string, aliasId: string): Observable<void>;
  changeProductStock(id: string, adjustment: number): Observable<Product>;
  deleteProduct(id: string): Observable<void>;
  uploadProductImage(id: string, image: File): Observable<Product>;
  createUser(request: UserCreateRequest): Observable<User>;
  createSalesman(request: Omit<UserCreateRequest, 'role'>): Observable<User>;
  getUsers(query?: {
    page?: number;
    limit?: number;
    search?: string;
    role?: User['role'];
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Observable<PageResponse<User>>;
  getSalesmen(
    query?: { page?: number; limit?: number; search?: string; sortBy?: string; sortOrder?: 'asc' | 'desc' },
  ): Observable<PageResponse<User>>;
  updateUser(id: string, request: UserUpdateRequest): Observable<User>;
  getUserBranchAccessHistory(id: string): Observable<UserBranchAccessHistory[]>;
  getUserBranchPermissions(id: string): Observable<UserBranchPermission[]>;
  replaceUserBranchPermissions(id: string, request: {
    branches: Array<{ branchId: string; actions: BranchPermissionAction[] }>;
    changeReason: string;
  }): Observable<UserBranchPermission[]>;
  updateSalesman(id: string, request: Omit<UserUpdateRequest, 'role'>): Observable<User>;
  uploadSalesmanImage(id: string, image: File): Observable<User>;
  removeSalesmanImage(id: string): Observable<User>;
  deactivateUser(id: string): Observable<void>;
  resetUserAccess(
    id: string,
    request: { password: string; restoreAccount: boolean },
  ): Observable<{ userId: string; active: boolean; sessionsRevoked: number }>;
  deactivateSalesman(id: string): Observable<void>;
  getUserRoles(): Observable<UserRole[]>;
  createUserRole(request: UserRoleCreateRequest): Observable<UserRole>;
  updateUserRole(id: string, request: UserRoleUpdateRequest): Observable<UserRole>;
  checkout(request: CheckoutRequest, idempotencyKey?: string): Observable<Sale>;
  checkoutSplitBill(request: SplitBillCheckoutRequest, idempotencyKey?: string): Observable<SplitBillCheckoutResponse>;
  getDailyReport(date: string): Observable<{ transactions: number; grossTotal: number }>;
}
