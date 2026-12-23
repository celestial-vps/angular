import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { adminGuard } from './core/auth/admin.guard';
import { cashierGuard } from './core/auth/cashier.guard';
import { customerGuard } from './core/auth/customer.guard';
import { supplierGuard } from './core/auth/supplier.guard';
import { permissionGuard } from './core/auth/permission.guard';
import { staffGuard } from './core/auth/staff.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/pages/login/login-page').then((module) => module.LoginPage),
  },
  {
    // Target of SSO_FRONTEND_CALLBACK_URL: the backend redirects here with ?code=... or ?error=...
    path: 'login/sso',
    data: { ssoCallback: true },
    loadComponent: () =>
      import('./features/auth/pages/login/login-page').then((module) => module.LoginPage),
  },
  {
    path: 'careers',
    loadComponent: () =>
      import('./features/public-careers/career-portal-page').then(
        (module) => module.CareerPortalPage,
      ),
  },
  {
    path: 'supplier/orders',
    canActivate: [authGuard, supplierGuard],
    loadComponent: () =>
      import('./features/supplier/supplier-portal-page').then(
        (module) => module.SupplierPortalPage,
      ),
  },
  {
    path: 'shop/shared-wishlist/:token',
    loadComponent: () =>
      import('./features/storefront/shared-wishlist-page').then((module) => module.SharedWishlistPage),
  },
  {
    path: 'track/:token',
    loadComponent: () =>
      import('./features/storefront/public-order-tracking-page').then(
        (module) => module.PublicOrderTrackingPage,
      ),
  },
  {
    path: 'shop/register',
    loadComponent: () =>
      import('./features/storefront/customer-register-page').then(
        (module) => module.CustomerRegisterPage,
      ),
  },
  {
    path: 'shop/orders',
    canActivate: [customerGuard],
    loadComponent: () =>
      import('./features/storefront/customer-orders-page').then(
        (module) => module.CustomerOrdersPage,
      ),
  },
  {
    path: 'shop/privacy',
    canActivate: [customerGuard],
    loadComponent: () =>
      import('./features/storefront/customer-privacy-page').then(
        (module) => module.CustomerPrivacyPage,
      ),
  },
  {
    path: 'shop/engagement',
    canActivate: [customerGuard],
    loadComponent: () =>
      import('./features/storefront/customer-engagement-page').then(
        (module) => module.CustomerEngagementPage,
      ),
  },
  {
      path: 'notifications',
      canActivate: [authGuard],
      loadComponent: () =>
        import('./features/notifications/notification-center-page').then(
          (module) => module.NotificationCenterPage,
        ),
  },
  {
    path: 'chat',
    canActivate: [authGuard],
    loadComponent: () => import('./features/chat/chat-page').then((module) => module.ChatPage),
  },
  {
    path: 'support',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/support/support-ticket-page').then(
        (module) => module.SupportTicketPage,
      ),
  },
  {
    path: 'shop',
    loadComponent: () =>
      import('./features/storefront/storefront-page').then(
        (module) => module.StorefrontPage,
      ),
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
    path: 'hris/employee-experience',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/admin/pages/hris/employee-experience-page').then(
        (module) => module.EmployeeExperiencePage,
      ),
  },
  {
    path: 'branch-dashboard',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/branch-dashboard/branch-dashboard-page').then(
        (module) => module.BranchDashboardPage,
      ),
  },
  {
    path: 'inventory-approvals',
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['inventory.approvals.view', 'inventory.approvals.decide'] },
    loadComponent: () =>
      import('./features/admin/pages/inventory-approvals/inventory-approvals-page').then(
        (module) => module.InventoryApprovalsPage,
      ),
  },
  {
    path: 'hris/governance',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/admin/pages/hris/governance-page').then(
        (module) => module.HrisGovernancePage,
      ),
  },
  {
    path: 'price-checker',
    canActivate: [authGuard, staffGuard],
    loadComponent: () =>
      import('./features/pos/pages/price-checker/price-checker-page').then(
        (module) => module.PriceCheckerPage,
      ),
  },
  {
    path: 'hris/shift-swaps',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/admin/pages/hris/shift-planning-page').then(
        (module) => module.MyShiftSwapsPage,
      ),
  },
  {
    // Staff self-service HR (attendance, leave, payslips...). Admins use /admin/my-hr and /admin/hris.
    path: 'my-hr/:section',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/admin/pages/hris/hris-page').then((module) => module.HrisPage),
  },
  { path: 'my-hr', pathMatch: 'full', redirectTo: 'my-hr/attendance' },
  {
    path: 'admin',
    canActivate: [authGuard, adminGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'products' },
      {
        path: 'search',
        loadComponent: () =>
          import('./features/admin/pages/global-search-page').then(
            (module) => module.GlobalSearchPage,
          ),
      },
      {
        path: 'platform-governance',
        loadComponent: () =>
          import('./features/admin/pages/platform-governance-page').then(
            (module) => module.PlatformGovernancePage,
          ),
      },
      {
        path: 'audit-logs',
        loadComponent: () =>
          import('./features/admin/pages/audit-logs/audit-logs-page').then(
            (module) => module.AuditLogsPage,
          ),
      },
      {
        path: 'governance-center',
        loadComponent: () =>
          import('./features/admin/pages/governance-center/governance-center-page').then(
            (module) => module.GovernanceCenterPage,
          ),
      },
      {
        path: 'api-catalog',
        loadComponent: () =>
          import('./features/admin/pages/api-catalog/api-catalog-page').then(
            (module) => module.ApiCatalogPage,
          ),
      },
      {
        path: 'notification-routing',
        loadComponent: () =>
          import('./features/admin/pages/notification-routing-page').then(
            (module) => module.NotificationRoutingPage,
          ),
      },
      {
        path: 'integrations',
        loadComponent: () =>
          import('./features/admin/pages/integrations-page').then(
            (module) => module.IntegrationsPage,
          ),
      },
      {
        path: 'marketplace',
        loadComponent: () =>
          import('./features/admin/pages/marketplace-operations-page').then(
            (module) => module.MarketplaceOperationsPage,
          ),
      },
      {
        path: 'data-quality',
        loadComponent: () =>
          import('./features/admin/pages/data-quality/data-quality-page').then(
            (module) => module.DataQualityPage,
          ),
      },
      {
        path: 'import-history',
        loadComponent: () =>
          import('./features/admin/pages/import-history/import-history-page').then(
            (module) => module.ImportHistoryPage,
          ),
      },
      { path: 'accounting', pathMatch: 'full', redirectTo: 'accounting/dashboard' },
      {
        path: 'accounting/supplier-finance',
        loadComponent: () =>
          import('./features/admin/pages/supplier-finance/supplier-finance-page').then(
            (module) => module.SupplierFinancePage,
          ),
      },
      {
        path: 'accounting/payables-aging',
        loadComponent: () =>
          import('./features/admin/pages/accounting/payables-aging-page').then(
            (module) => module.PayablesAgingPage,
          ),
      },
      {
        path: 'accounting/vat',
        loadComponent: () =>
          import('./features/admin/pages/accounting/vat-return-page').then(
            (module) => module.VatReturnPage,
          ),
      },
      {
        path: 'accounting/pph23',
        loadComponent: () =>
          import('./features/admin/pages/accounting/pph23-withholdings-page').then(
            (module) => module.Pph23WithholdingsPage,
          ),
      },
      {
        path: 'accounting/tax-submissions',
        loadComponent: () =>
          import('./features/admin/pages/accounting/manual-tax-submissions-page').then(
            (module) => module.ManualTaxSubmissionsPage,
          ),
      },
      {
        path: 'accounting/consolidation',
        loadComponent: () =>
          import('./features/admin/pages/accounting/consolidation-page').then(
            (module) => module.AccountingConsolidationPage,
          ),
      },
      {
        path: 'accounting/supplier-invoices',
        loadComponent: () =>
          import('./features/admin/pages/accounting/supplier-invoice-captures-page').then(
            (module) => module.SupplierInvoiceCapturesPage,
          ),
      },
      {
        path: 'accounting/intercompany-eliminations',
        loadComponent: () =>
          import('./features/admin/pages/accounting/intercompany-eliminations-page').then(
            (module) => module.IntercompanyEliminationsPage,
          ),
      },
      {
        path: 'market-prices',
        loadComponent: () => import('./features/admin/pages/competitor-prices/competitor-prices-page').then((module) => module.CompetitorPricesPage),
      },
      {
        path: 'sustainability/emissions',
        loadComponent: () => import('./features/admin/pages/sustainability/sustainability-emissions-page').then((module) => module.SustainabilityEmissionsPage),
      },
      {
        path: 'operations/:moduleKey',
        loadComponent: () => import('./features/admin/pages/operational-register-page').then((module) => module.OperationalRegisterPage),
      },
      {
        path: 'sustainability/waste',
        loadComponent: () => import('./features/admin/pages/sustainability/waste-dashboard-page').then((module) => module.WasteDashboardPage),
      },
      {
        path: 'supplier-delivery-appointments',
        loadComponent: () => import('./features/admin/pages/supplier-delivery-appointments/supplier-delivery-appointments-page').then((module) => module.SupplierDeliveryAppointmentsPage),
      },
      {
        path: 'sales-quotations',
        loadComponent: () => import('./features/admin/pages/sales-quotations/sales-quotations-page').then((module) => module.SalesQuotationsPage),
      },
      {
        path: 'equipment-maintenance-backlog',
        loadComponent: () => import('./features/admin/pages/equipment-maintenance-backlog/equipment-maintenance-backlog-page').then((module) => module.EquipmentMaintenanceBacklogPage),
      },
      {
        path: 'equipment-calibrations',
        loadComponent: () => import('./features/admin/pages/equipment-calibrations/equipment-calibrations-page').then((module) => module.EquipmentCalibrationsPage),
      },
      {
        path: 'accounting/:section',
        loadComponent: () =>
          import('./features/admin/pages/accounting/accounting-page').then(
            (module) => module.AccountingPage,
          ),
      },
      {
        path: 'units',
        loadComponent: () =>
          import('./features/admin/pages/units/units-page').then(
            (module) => module.UnitsPage,
          ),
      },
      {
        path: 'products',
        data: { productType: 'product' },
        loadComponent: () =>
          import('./features/admin/pages/management/product-management-page').then(
            (module) => module.ProductManagementPage,
          ),
      },
      {
        path: 'product-variants',
        data: { productType: 'variant' },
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
        path: 'product-compatibilities',
        loadComponent: () =>
          import('./features/admin/pages/product-compatibilities/product-compatibilities-page').then(
            (module) => module.ProductCompatibilitiesPage,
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
        path: 'branches',
        loadComponent: () =>
          import('./features/admin/pages/branches/branches-page').then(
            (module) => module.BranchesPage,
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
        path: 'navigation-menus',
        loadComponent: () =>
          import('./features/admin/pages/navigation-menus/navigation-menus-page').then(
            (module) => module.NavigationMenusPage,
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
        path: 'customer-analytics',
        loadComponent: () =>
          import('./features/admin/pages/customer-analytics/customer-rfm-page').then(
            (module) => module.CustomerRfmPage,
          ),
      },
      {
        path: 'crm-campaigns',
        loadComponent: () =>
          import('./features/admin/pages/crm-campaigns/crm-campaigns-page').then(
            (module) => module.CrmCampaignsPage,
          ),
      },
      {
        path: 'business-planning',
        loadComponent: () =>
          import('./features/admin/pages/business-planning/business-planning-page').then(
            (module) => module.BusinessPlanningPage,
          ),
      },
      {
        path: 'business-risk',
        loadComponent: () =>
          import('./features/admin/pages/business-risk/business-risk-page').then(
            (module) => module.BusinessRiskPage,
          ),
      },
      {
        path: 'customer-privacy',
        loadComponent: () =>
          import('./features/admin/pages/customer-privacy/customer-privacy-admin-page').then(
            (module) => module.CustomerPrivacyAdminPage,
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
        path: 'production',
        loadComponent: () =>
          import('./features/admin/pages/production/production-page').then(
            (module) => module.ProductionPage,
          ),
      },
      {
        path: 'production-recipes',
        loadComponent: () =>
          import('./features/admin/pages/production-recipes/production-recipes-page').then(
            (module) => module.ProductionRecipesPage,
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
        path: 'purchase-requisitions',
        loadComponent: () =>
          import('./features/admin/pages/purchase-requisitions/purchase-requisitions-page').then(
            (module) => module.PurchaseRequisitionsPage,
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
        path: 'inventory-capacity',
        loadComponent: () =>
          import('./features/admin/pages/inventory-capacity/inventory-capacity-page').then(
            (module) => module.InventoryCapacityPage,
          ),
      },
      {
        path: 'inventory-replenishment',
        loadComponent: () =>
          import('./features/admin/pages/inventory-replenishment/inventory-replenishment-page').then(
            (module) => module.InventoryReplenishmentPage,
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
        path: 'pos/:section',
        loadComponent: () =>
          import('./features/admin/pages/pos-operations/pos-operations-page').then(
            (module) => module.PosOperationsPage,
          ),
      },
      {
        path: 'pos-controls',
        loadComponent: () =>
          import('./features/admin/pages/pos-operational-controls-page').then(
            (module) => module.PosOperationalControlsPage,
          ),
      },
      {
        path: 'pos-merchandising',
        loadComponent: () =>
          import('./features/admin/pages/pos-merchandising-page').then(
            (module) => module.PosMerchandisingPage,
          ),
      },
      {
        path: 'pos-service-orders',
        loadComponent: () =>
          import('./features/admin/pages/pos-service-orders-page').then(
            (module) => module.PosServiceOrdersPage,
          ),
      },
      {
        path: 'pos-productivity',
        loadComponent: () =>
          import('./features/admin/pages/pos-productivity/pos-productivity-page').then(
            (module) => module.PosProductivityPage,
          ),
      },
      {
        path: 'hris/workforce',
        loadComponent: () =>
          import('./features/admin/pages/hris/shift-planning-page').then(
            (module) => module.ShiftPlanningPage,
          ),
      },
      {
        path: 'hris/employee-experience',
        loadComponent: () =>
          import('./features/admin/pages/hris/employee-experience-page').then(
            (module) => module.EmployeeExperiencePage,
          ),
      },
      {
        path: 'hris/policies',
        loadComponent: () =>
          import('./features/admin/pages/hris/policy-documents-page').then(
            (module) => module.HrisPolicyDocumentsPage,
          ),
      },
      {
        path: 'hris/payroll-finance',
        loadComponent: () =>
          import('./features/admin/pages/hris/payroll-finance-page').then(
            (module) => module.PayrollFinancePage,
          ),
      },
      {
        path: 'hris/governance',
        loadComponent: () =>
          import('./features/admin/pages/hris/governance-page').then(
            (module) => module.HrisGovernancePage,
          ),
      },
      {
        path: 'hris/recruitment-offers',
        loadComponent: () =>
          import('./features/admin/pages/hris/recruitment-offers-page').then((module) => module.RecruitmentOffersPage),
      },
      {
        path: 'hris/performance-calibration',
        loadComponent: () =>
          import('./features/admin/pages/hris/performance-calibration-page').then((module) => module.PerformanceCalibrationPage),
      },
      {
        path: 'carrier-shipments',
        loadComponent: () =>
          import('./features/admin/pages/carrier-shipments/carrier-shipments-page').then((module) => module.CarrierShipmentsPage),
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
        path: 'warranty-claims',
        loadComponent: () =>
          import('./features/admin/pages/warranty-claims/warranty-claims-page').then(
            (module) => module.WarrantyClaimsPage,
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
        path: 'store-operations',
        loadComponent: () =>
          import('./features/admin/pages/store-operations/store-operations-page').then(
            (module) => module.StoreOperationsPage,
          ),
      },
      {
        path: 'internal-workflows',
        loadComponent: () =>
          import('./features/admin/pages/internal-workflows/internal-workflows-page').then(
            (module) => module.InternalWorkflowsPage,
          ),
      },
      {
        path: 'branch-operating-costs',
        loadComponent: () =>
          import('./features/admin/pages/branch-operating-costs/branch-operating-costs-page').then(
            (module) => module.BranchOperatingCostsPage,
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
          {
            path: 'scheduled',
            loadComponent: () =>
              import('./features/admin/pages/reports/scheduled-reports-page').then(
                (module) => module.ScheduledReportsPage,
              ),
          },
        ],
      },
    ],
  },
  {
    path: '',
    canActivate: [cashierGuard],
    loadComponent: () =>
      import('./features/pos/pages/cashier/cashier-page').then((module) => module.CashierPage),
  },
  { path: '**', redirectTo: '' },
];
