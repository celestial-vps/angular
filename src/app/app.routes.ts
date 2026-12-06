import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { adminGuard } from './core/auth/admin.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/pages/login/login-page').then((module) => module.LoginPage),
  },
  {
    path: 'account/security',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/account-security/account-security-page').then(
        (module) => module.AccountSecurityPage,
      ),
  },
  {
    path: 'admin',
    canActivate: [authGuard, adminGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'products' },
      { path: 'accounting', pathMatch: 'full', redirectTo: 'accounting/dashboard' },
      {
        path: 'accounting/:section',
        loadComponent: () =>
          import('./features/admin/pages/accounting/accounting-page').then(
            (module) => module.AccountingPage,
          ),
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./features/admin/pages/management/product-management-page').then(
            (module) => module.ProductManagementPage,
          ),
      },
      {
        path: 'product-categories',
        loadComponent: () =>
          import('./features/admin/pages/product-categories/product-categories-page').then(
            (module) => module.ProductCategoriesPage,
          ),
      },
      {
        path: 'users',
        data: { section: 'users' },
        loadComponent: () =>
          import('./features/admin/pages/management/management-page').then(
            (module) => module.ManagementPage,
          ),
      },
      {
        path: 'salesmen',
        data: { section: 'salesmen' },
        loadComponent: () =>
          import('./features/admin/pages/management/management-page').then(
            (module) => module.ManagementPage,
          ),
      },
      {
        path: 'roles',
        data: { section: 'roles' },
        loadComponent: () =>
          import('./features/admin/pages/management/management-page').then(
            (module) => module.ManagementPage,
          ),
      },
      {
        path: 'customers',
        loadComponent: () =>
          import('./features/admin/pages/customers/customers-page').then(
            (module) => module.CustomersPage,
          ),
      },
      {
        path: 'vendors',
        loadComponent: () =>
          import('./features/admin/pages/vendors/vendors-page').then(
            (module) => module.VendorsPage,
          ),
      },
      {
        path: 'raw-materials',
        loadComponent: () =>
          import('./features/admin/pages/raw-materials/raw-materials-page').then(
            (module) => module.RawMaterialsPage,
          ),
      },
      {
        path: 'purchases',
        loadComponent: () =>
          import('./features/admin/pages/purchases/purchases-page').then(
            (module) => module.PurchasesPage,
          ),
      },
      {
        path: 'inventory-losses',
        loadComponent: () =>
          import('./features/admin/pages/inventory-losses/inventory-losses-page').then(
            (module) => module.InventoryLossesPage,
          ),
      },
      {
        path: 'inventory',
        loadComponent: () =>
          import('./features/admin/pages/inventory/inventory-page').then(
            (module) => module.InventoryPage,
          ),
      },
      {
        path: 'inventory-scanner',
        loadComponent: () =>
          import('./features/admin/pages/inventory-scanner/inventory-scanner-page').then(
            (module) => module.InventoryScannerPage,
          ),
      },
      {
        path: 'inventory-planning/:section',
        loadComponent: () =>
          import('./features/admin/pages/inventory-planning/inventory-planning-page').then(
            (module) => module.InventoryPlanningPage,
          ),
      },
      {
        path: 'inventory-operations/:section',
        loadComponent: () =>
          import('./features/admin/pages/inventory-operations/inventory-operations-page').then(
            (module) => module.InventoryOperationsPage,
          ),
      },
      {
        path: 'inventory-approvals',
        loadComponent: () =>
          import('./features/admin/pages/inventory-approvals/inventory-approvals-page').then(
            (module) => module.InventoryApprovalsPage,
          ),
      },
      {
        path: 'pos/:section',
        loadComponent: () =>
          import('./features/admin/pages/pos-operations/pos-operations-page').then(
            (module) => module.PosOperationsPage,
          ),
      },
      {
        path: 'hris/:section',
        loadComponent: () =>
          import('./features/admin/pages/hris/hris-page').then((module) => module.HrisPage),
      },
      {
        path: 'sales-returns',
        loadComponent: () =>
          import('./features/admin/pages/sales-returns/sales-returns-page').then(
            (module) => module.SalesReturnsPage,
          ),
      },
      {
        path: 'my-hr/:section',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/admin/pages/hris/hris-page').then((module) => module.HrisPage),
      },
      {
        path: 'equipment',
        loadComponent: () =>
          import('./features/admin/pages/equipment/equipment-page').then(
            (module) => module.EquipmentPage,
          ),
      },
      {
        path: 'reports',
        children: [
          {
            path: 'sales',
            loadComponent: () =>
              import('./features/admin/pages/reports/sales-report-page').then(
                (module) => module.SalesReportPage,
              ),
          },
          {
            path: 'purchases',
            loadComponent: () =>
              import('./features/admin/pages/reports/purchases-report-page').then(
                (module) => module.PurchasesReportPage,
              ),
          },
          {
            path: 'raw-materials',
            loadComponent: () =>
              import('./features/admin/pages/reports/raw-materials-report-page').then(
                (module) => module.RawMaterialsReportPage,
              ),
          },
          {
            path: 'equipment',
            loadComponent: () =>
              import('./features/admin/pages/reports/equipment-report-page').then(
                (module) => module.EquipmentReportPage,
              ),
          },
          {
            path: 'profit-loss',
            loadComponent: () =>
              import('./features/admin/pages/reports/profit-loss-report-page').then(
                (module) => module.ProfitLossReportPage,
              ),
          },
          {
            path: 'inventory-history',
            loadComponent: () =>
              import('./features/admin/pages/reports/inventory-history-report-page').then(
                (module) => module.InventoryHistoryReportPage,
              ),
          },
        ],
      },
    ],
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/pos/pages/cashier/cashier-page').then((module) => module.CashierPage),
  },
  { path: '**', redirectTo: '' },
];
