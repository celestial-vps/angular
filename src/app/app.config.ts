import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { authInterceptor } from './core/http/auth.interceptor';
import { routes } from './app.routes';
import { CustomerApiService } from './core/data-access/customer-api.service';
import { EquipmentApiService } from './core/data-access/equipment-api.service';
import { InventoryLossApiService } from './core/data-access/inventory-loss-api.service';
import { PosApiService } from './core/data-access/pos-api.service';
import { ProductCategoryApiService } from './core/data-access/product-category-api.service';
import { PurchaseApiService } from './core/data-access/purchase-api.service';
import { RawMaterialApiService } from './core/data-access/raw-material-api.service';
import { ReportsApiService } from './core/data-access/reports-api.service';
import { VendorApiService } from './core/data-access/vendor-api.service';
import { AccountingApiService } from './core/data-access/accounting-api.service';
import { CUSTOMER_REPOSITORY } from './features/admin/application/customer-repository.token';
import { EQUIPMENT_REPOSITORY } from './features/admin/application/equipment-repository.token';
import { INVENTORY_LOSS_REPOSITORY } from './features/admin/application/inventory-loss-repository.token';
import { PURCHASE_REPOSITORY } from './features/admin/application/purchase-repository.token';
import { PRODUCT_CATEGORY_REPOSITORY } from './features/admin/application/product-category-repository.token';
import { RAW_MATERIAL_REPOSITORY } from './features/admin/application/raw-material-repository.token';
import { REPORTS_REPOSITORY } from './features/admin/application/reports-repository.token';
import { VENDOR_REPOSITORY } from './features/admin/application/vendor-repository.token';
import { ACCOUNTING_REPOSITORY } from './features/admin/application/accounting-repository.token';
import { POS_REPOSITORY } from './features/pos/application/pos-repository.token';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withInMemoryScrolling({ anchorScrolling: 'enabled' })),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: POS_REPOSITORY, useExisting: PosApiService },
    { provide: CUSTOMER_REPOSITORY, useExisting: CustomerApiService },
    { provide: VENDOR_REPOSITORY, useExisting: VendorApiService },
    { provide: RAW_MATERIAL_REPOSITORY, useExisting: RawMaterialApiService },
    { provide: PURCHASE_REPOSITORY, useExisting: PurchaseApiService },
    { provide: PRODUCT_CATEGORY_REPOSITORY, useExisting: ProductCategoryApiService },
    { provide: INVENTORY_LOSS_REPOSITORY, useExisting: InventoryLossApiService },
    { provide: EQUIPMENT_REPOSITORY, useExisting: EquipmentApiService },
    { provide: REPORTS_REPOSITORY, useExisting: ReportsApiService },
    { provide: ACCOUNTING_REPOSITORY, useExisting: AccountingApiService },
  ],
};
