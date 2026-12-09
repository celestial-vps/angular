import { signal } from '@angular/core';
import { ComponentFixture } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { User } from '../../../../shared/models/identity.models';
import { PageResponse } from '../../../../shared/models/pagination.models';
import { Product } from '../../../../shared/models/product.models';
import { Customer } from '../../../admin/domain/models/customer.models';
import { CustomerApiService } from '../../../../core/data-access/customer-api.service';
import { AccountingApiService } from '../../../../core/data-access/accounting-api.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { OfflineCheckoutStore } from '../../../../core/data-access/offline-checkout-store.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { PosOperationsApiService } from '../../../../core/data-access/pos-operations-api.service';
import { CUSTOMER_REPOSITORY } from '../../../admin/application/customer-repository.token';
import { POS_REPOSITORY } from '../../application/pos-repository.token';
import { CashierPage } from './cashier-page';

describe('CashierPage navigation', () => {
  const defaultDailyReport = () => of({ transactions: 0, grossTotal: 0 });

  const assignedCustomer: Customer = {
    id: '550e8400-e29b-41d4-a716-446655440030',
    name: 'Customer Sales',
    phone: '081234567890',
    email: null,
    address: null,
    notes: null,
    salesmanId: '550e8400-e29b-41d4-a716-446655440031',
    salesmanName: 'Salesman Toko',
    active: true,
  };

  async function render(
    role: User['role'],
    getDailyReport: () => Observable<{
      transactions: number;
      grossTotal: number;
    }> = defaultDailyReport,
    getProducts: (query?: {
      page?: number;
      limit?: number;
      search?: string;
      warehouseId?: string;
    }) => Observable<PageResponse<Product>> = () =>
      of({ data: [], pagination: { page: 1, limit: 30, total: 0 } }),
    onFixture?: (fixture: ComponentFixture<CashierPage>) => void,
    posOperationsApi: Record<string, unknown> = {},
    inventoryApi: Record<string, unknown> = {},
    offlineStore: Record<string, unknown> = {},
  ): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [CashierPage],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user: signal<User>({
              id: '550e8400-e29b-41d4-a716-446655440000',
              name: role === 'admin' ? 'Admin Toko' : 'Kasir Toko',
              email: `${role}@example.test`,
              role,
              active: true,
            }),
          },
        },
        {
          provide: PosApiService,
          useValue: {
            getProducts,
            getDailyReport,
            checkout: vi.fn(() => of({
              id: 'sale-1',
              status: 'done',
              items: [],
              subtotal: '0',
              discountAmount: '0',
              taxAmount: '0',
              total: '0',
              amountPaid: '0',
              changeDue: '0',
              createdAt: '2026-12-09T00:00:00.000Z',
            })),
          },
        },
        {
          provide: CustomerApiService,
          useValue: {
            getCustomers: () =>
              of({
                data: [assignedCustomer],
                pagination: { page: 1, limit: 20, total: 1 },
              }),
          },
        },
        { provide: AccountingApiService, useValue: { getPosSettings: () => of({ taxRate: '0' }) } },
        {
          provide: PosOperationsApiService,
          useValue: {
            getCurrentShift: () => of(null),
            getActivePromotions: () => of([]),
            getBusinessPolicy: () => of({ currencyPerPoint: '1' }),
            listRegisters: () => of([]),
            getRegisterPreferences: () => of({ registerId: '', preferences: {}, updatedAt: null }),
            getRegisterFavorites: () => of({ registerId: '', productIds: [], categoryIds: [] }),
            updateRegisterPreferences: () => of({ registerId: '', preferences: {}, updatedAt: null }),
            updateRegisterFavorites: () => of({ registerId: '', productIds: [], categoryIds: [] }),
            quoteCurrentPrices: () => of([]),
            ...posOperationsApi,
          },
        },
        {
          provide: OfflineCheckoutStore,
          useValue: {
            list: () => Promise.resolve([]),
            update: vi.fn(),
            listParkedCarts: () => Promise.resolve([]),
            saveParkedCart: vi.fn(() => Promise.resolve()),
            deleteParkedCart: vi.fn(() => Promise.resolve()),
            getCashierDraft: () => Promise.resolve(null),
            saveCashierDraft: vi.fn(() => Promise.resolve()),
            deleteCashierDraft: vi.fn(() => Promise.resolve()),
            ...offlineStore,
          },
        },
        {
          provide: InventoryApiService,
          useValue: {
            getPosWarehouses: () => of([{
              id: '550e8400-e29b-41d4-a716-446655440099',
              code: 'MAIN',
              name: 'Gudang Utama',
              active: true,
              isPosDefault: true,
              locations: [],
            }]),
            getMyPosReservations: () => of([]),
            ...inventoryApi,
          },
        },
        { provide: POS_REPOSITORY, useExisting: PosApiService },
        { provide: CUSTOMER_REPOSITORY, useExisting: CustomerApiService },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CashierPage);
    fixture.detectChanges();
    onFixture?.(fixture);
    return fixture.nativeElement as HTMLElement;
  }

  it('loads 30 products first and requests another page when the scroll sentinel is reached', async () => {
    let intersectionCallback: IntersectionObserverCallback | undefined;
    class TestIntersectionObserver {
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds: number[] = [];

      constructor(callback: IntersectionObserverCallback) {
        intersectionCallback = callback;
      }

      disconnect(): void {}
      observe(): void {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
      unobserve(): void {}
    }
    vi.stubGlobal('IntersectionObserver', TestIntersectionObserver);

    const getProducts = vi.fn((query?: { page?: number; limit?: number; warehouseId?: string }) =>
      of({
        data: [],
        pagination: {
          page: query?.page ?? 1,
          limit: query?.limit ?? 30,
          total: 60,
        },
      }),
    );
    let fixture: ComponentFixture<CashierPage> | undefined;
    try {
      const element = await render('cashier', defaultDailyReport, getProducts, (value) => {
        fixture = value;
      });

      await new Promise((resolve) => setTimeout(resolve, 300));
      fixture?.detectChanges();
      expect(getProducts.mock.calls[0]?.[0]).toEqual({
        page: 1,
        limit: 30,
        search: '',
        warehouseId: '550e8400-e29b-41d4-a716-446655440099',
      });
      expect(element.querySelector('.product-load-sentinel')).not.toBeNull();

      intersectionCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
      await new Promise((resolve) => setTimeout(resolve, 300));

      expect(getProducts.mock.calls[1]?.[0]).toEqual({
        page: 2,
        limit: 30,
        search: '',
        warehouseId: '550e8400-e29b-41d4-a716-446655440099',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('uses the default warehouse in the POS selector', async () => {
    const element = await render('cashier');
    const warehouseSelect = element.querySelector<HTMLSelectElement>('[aria-label="Pilih gudang POS"]');

    expect(warehouseSelect?.value).toBe('550e8400-e29b-41d4-a716-446655440099');
    expect(warehouseSelect?.selectedOptions[0]?.textContent).toContain('Gudang Utama');
  });

  it('records cashier cart additions in the scan and correction history', async () => {
    const product: Product = {
      id: '550e8400-e29b-41d4-a716-446655440088',
      name: 'Produk Riwayat',
      sku: 'HISTORY-1',
      barcode: '1234567890123',
      category: 'Umum',
      salePrice: 100,
      stock: 5,
      unit: 'pcs',
      active: true,
    };
    let fixture: ComponentFixture<CashierPage> | undefined;
    const element = await render(
      'cashier',
      defaultDailyReport,
      () => of({ data: [product], pagination: { page: 1, limit: 30, total: 1 } }),
      (value) => { fixture = value; },
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    fixture?.detectChanges();
    element.querySelector<HTMLButtonElement>('.product-card')?.click();
    fixture?.detectChanges();

    expect(element.querySelector('.cart-audit-panel')?.textContent).toContain('Produk Riwayat');
    expect(element.querySelector('.cart-audit-entry')?.textContent).toContain('0 → 1');
  });

  it('offers gift cards alongside cash, QRIS and EDC payment methods at checkout', async () => {
    const element = await render('cashier');
    const methodSelect = element.querySelector<HTMLSelectElement>('[aria-label="Metode pembayaran"]');

    expect(Array.from(methodSelect?.options ?? []).map((option) => option.value)).toEqual([
      'cash',
      'bank_transfer',
      'card',
      'qris',
      'edc',
      'gift_card',
      'store_credit',
      'on_account',
    ]);
  });

  it('looks up gift-card balance before allowing its use at checkout', async () => {
    const lookupGiftCard = vi.fn(() => of({
      id: 'gift-card-1',
      lastFour: '1234',
      balance: '25000.00',
      initialBalance: '25000.00',
      customerId: null,
      expiresAt: null,
      status: 'active' as const,
      createdAt: '2026-12-08T00:00:00.000Z',
    }));
    const element = await render('cashier', defaultDailyReport, undefined, undefined, { lookupGiftCard });
    const codeInput = element.querySelector<HTMLInputElement>('[aria-label="Kode gift card"]');
    expect(codeInput).not.toBeNull();
    codeInput!.value = 'A'.repeat(40);
    codeInput!.dispatchEvent(new Event('input', { bubbles: true }));
    Array.from(element.querySelectorAll('button')).find((button) => button.textContent?.includes('Periksa'))?.click();

    expect(lookupGiftCard).toHaveBeenCalledWith('A'.repeat(40));
    expect(element.textContent).toContain('1234');
  });

  it('parks and clears the active cart on this device', async () => {
    const product: Product = {
      id: '550e8400-e29b-41d4-a716-446655440010',
      name: 'Produk Parkir',
      sku: 'PARK-1',
      category: 'Umum',
      salePrice: 2500,
      stock: 5,
      unit: 'pcs',
      active: true,
    };
    const getProducts = vi.fn(() => of({
      data: [product],
      pagination: { page: 1, limit: 30, total: 1 },
    }));
    let fixture: ComponentFixture<CashierPage> | undefined;
    const element = await render('cashier', defaultDailyReport, getProducts, (value) => {
      fixture = value;
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    fixture?.detectChanges();
    element.querySelector<HTMLButtonElement>('[aria-label="Tambah Produk Parkir ke keranjang"]')?.click();
    fixture?.detectChanges();
    const nameInput = element.querySelector<HTMLInputElement>('[aria-label="Nama keranjang parkir"]');
    nameInput!.value = 'Pesanan ditunda';
    nameInput!.dispatchEvent(new Event('input', { bubbles: true }));
    fixture?.detectChanges();
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Parkir keranjang'))?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture?.detectChanges();

    const store = TestBed.inject(OfflineCheckoutStore);
    expect(store.saveParkedCart).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Pesanan ditunda',
      userId: '550e8400-e29b-41d4-a716-446655440000',
      items: [expect.objectContaining({ product, quantity: 1 })],
    }));
    expect(element.textContent).toContain('disimpan di perangkat ini');
    expect(element.textContent).toContain('Keranjang masih kosong');
  });

  it('offers recovery for a saved cashier draft without restoring payment details', async () => {
    const product: Product = {
      id: '550e8400-e29b-41d4-a716-446655440012',
      name: 'Produk Draft',
      sku: 'DRAFT-1',
      category: 'Umum',
      salePrice: 4000,
      stock: 5,
      unit: 'pcs',
      active: true,
    };
    const draft = {
      userId: '550e8400-e29b-41d4-a716-446655440000',
      savedAt: '2026-12-09T08:00:00.000Z',
      expiresAt: '2026-12-10T08:00:00.000Z',
      items: [{ product, quantity: 2, serialNumbers: [] }],
      warehouseId: '550e8400-e29b-41d4-a716-446655440099',
      customerId: '',
      discountAmount: null,
      couponCode: '',
      loyaltyPoints: 0,
      channel: 'in_store' as const,
      fulfillmentType: 'counter' as const,
    };
    let fixture: ComponentFixture<CashierPage> | undefined;
    const element = await render(
      'cashier',
      defaultDailyReport,
      undefined,
      (value) => { fixture = value; },
      {},
      {},
      { getCashierDraft: () => Promise.resolve(draft) },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture?.detectChanges();

    expect(element.textContent).toContain('Draft transaksi ditemukan');
    expect(element.textContent).toContain('Pembayaran, faktur bisnis, nama penerima');
    element.querySelector<HTMLButtonElement>('.parked-cart-panel .button-primary')?.click();
    fixture?.detectChanges();
    expect(element.textContent).toContain('Produk Draft');
    expect(element.textContent).toContain('Periksa kembali harga, stok, pelanggan');
  });

  it('auto-saves only the cashier cart data and excludes product cost and payment details', async () => {
    const product: Product = {
      id: '550e8400-e29b-41d4-a716-446655440013',
      name: 'Produk Autosave',
      sku: 'AUTO-1',
      category: 'Umum',
      salePrice: 6000,
      costPrice: 2500,
      stock: 5,
      unit: 'pcs',
      active: true,
    };
    const getProducts = vi.fn(() => of({
      data: [product],
      pagination: { page: 1, limit: 30, total: 1 },
    }));
    const saveCashierDraft = vi.fn((_userId: string, _draft: unknown) => Promise.resolve());
    let fixture: ComponentFixture<CashierPage> | undefined;
    const element = await render(
      'cashier',
      defaultDailyReport,
      getProducts,
      (value) => { fixture = value; },
      {},
      {},
      { saveCashierDraft },
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    fixture?.detectChanges();
    element.querySelector<HTMLButtonElement>('[aria-label="Tambah Produk Autosave ke keranjang"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(saveCashierDraft).toHaveBeenCalledOnce();
    expect(saveCashierDraft).toHaveBeenCalledWith(
      '550e8400-e29b-41d4-a716-446655440000',
      expect.objectContaining({
        items: [expect.objectContaining({ quantity: 1 })],
      }),
    );
    const savedDraft = saveCashierDraft.mock.calls[0][1] as {
      items: Array<{ product: Record<string, unknown> }>;
      paymentMethod?: string;
      amountPaid?: string;
    };
    expect(savedDraft).not.toHaveProperty('paymentMethod');
    expect(savedDraft).not.toHaveProperty('amountPaid');
    expect(savedDraft.items[0].product).not.toHaveProperty('costPrice');
  });

  it('keeps cashier training checkout local and does not create a sale', async () => {
    const product: Product = {
      id: '550e8400-e29b-41d4-a716-446655440011',
      name: 'Produk Latihan',
      sku: 'TRAIN-1',
      category: 'Umum',
      salePrice: 3000,
      stock: 5,
      unit: 'pcs',
      active: true,
    };
    const getProducts = vi.fn(() => of({
      data: [product],
      pagination: { page: 1, limit: 30, total: 1 },
    }));
    let fixture: ComponentFixture<CashierPage> | undefined;
    const element = await render('cashier', defaultDailyReport, getProducts, (value) => {
      fixture = value;
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    fixture?.detectChanges();
    element.querySelector<HTMLButtonElement>('[aria-label="Tambah Produk Latihan ke keranjang"]')?.click();
    const trainingSwitch = element.querySelector<HTMLInputElement>('.training-mode-toggle input');
    trainingSwitch!.checked = true;
    trainingSwitch!.dispatchEvent(new Event('change', { bubbles: true }));
    fixture?.detectChanges();
    element.querySelector<HTMLElement>('.checkout-button')?.click();
    fixture?.detectChanges();

    expect(TestBed.inject(PosApiService).checkout).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Tidak ada penjualan, pembayaran, atau perubahan stok');
  });

  it('shows only Sales navigation to cashiers', async () => {
    const element = await render('cashier');
    const items = Array.from(
      element.querySelectorAll('[aria-label="Navigasi utama"] .nav-item > span:nth-child(2)'),
    ).map((item) => item.textContent?.trim());

    expect(items).toEqual(['Sales', 'Notifikasi', 'HR Saya']);
  });

  it('gives customer accounts the same Sales-only navigation as cashiers', async () => {
    const element = await render('customer');
    const items = Array.from(
      element.querySelectorAll('[aria-label="Navigasi utama"] .nav-item > span:nth-child(2)'),
    ).map((item) => item.textContent?.trim());

    expect(items).toEqual(['Sales', 'Notifikasi']);
    expect(element.querySelector('.profile-info small')?.textContent?.trim()).toBe('Customer');
    expect(element.textContent).toContain('Mode katalog');
    expect(element.textContent).toContain(
      'Pembuatan transaksi hanya tersedia untuk admin, kasir, dan salesman.',
    );
    expect(element.querySelector('.checkout-button')).toBeNull();
  });

  it('shows sales, separate HRIS and payroll items, and a collapsible accounting menu to administrators', async () => {
    let fixture: ComponentFixture<CashierPage> | undefined;
    const element = await render('admin', defaultDailyReport, undefined, (value) => {
      fixture = value;
    });
    const items = Array.from(
      element.querySelectorAll('[aria-label="Navigasi utama"] .nav-item > span:nth-child(2)'),
    ).map((item) => item.textContent?.trim());

    expect(items).toEqual([
      'Sales',
      'Notifikasi',
      'Customer',
      'Salesman',
      'Produk',
      'Kategori Produk',
      'Pengguna',
      'Cabang',
      'Role',
      'Vendor',
      'Bahan Baku',
      'Peralatan',
      'Data Karyawan',
      'Absensi',
      'Shift Kerja',
      'Cuti',
      'Lembur',
      'Payroll',
      'KPI',
      'Rekrutmen',
      'Onboarding/Offboarding',
      'Dokumen',
      'Pelatihan',
      'Laporan HR',
      'Persetujuan',
      'Audit HR',
      'Organisasi',
      'Reimbursement',
      'Saldo Cuti',
      'Pengembangan',
      'Pembelian Bahan Baku',
      'Inventory Multi-Gudang',
      'Scanner Barcode',
      'Perencanaan & Forecast',
      'Reservasi / Backorder',
      'Bin / Putaway',
      'Persetujuan Inventory',
      'Pengadaan / PO',
      'QC & Karantina',
      'Transfer Antar-Gudang',
      'Retur Supplier',
      'Cycle Count',
      'Lot / Serial & Recall',
      'Picking / Pengiriman',
      'Retur Penjualan',
      'Garansi & Servis',
      'Barang Rusak / Kedaluwarsa',
      'Pusat Operasional',
      'Biaya Operasional Cabang',
      'Analitik Operasional POS',
      'Promosi & Kupon',
      'Rekonsiliasi Pembayaran',
      'Shift Kasir',
      'Antrean Offline',
      'Kebijakan Loyalty',
      'Harga per Kanal/Cabang',
      'Kesiapan Layanan',
      'Penjualan',
      'Pembelian',
      'Bahan Baku',
      'Peralatan',
      'Inventory Historis',
      'Scorecard Supplier',
      'Audit Inventory',
      'Laba Rugi',
      'Laporan Terjadwal',
      'Dashboard Akuntansi',
      'Daftar Akun',
      'Jurnal Umum',
      'Kas & Bank',
      'Penjualan',
      'Pembelian',
      'Persediaan & HPP',
      'Piutang Usaha',
      'Utang Usaha',
      'Beban Operasional',
      'Aset Tetap',
      'Pajak',
      'Laporan Keuangan',
      'Laba Rugi',
      'Neraca',
      'Arus Kas',
      'Buku Besar',
      'Neraca Saldo',
      'Saldo Awal',
      'Tutup Buku',
      'Pengaturan Akuntansi',
      'Pusat Kualitas Data',
      'Riwayat Impor',
    ]);
    const accountingNavigation = element.querySelector<HTMLElement>('[aria-label="ACCOUNTING"]');
    expect(accountingNavigation?.hidden).toBe(true);
    const accountingToggle = element.querySelector<HTMLButtonElement>('[aria-label="Toggle ACCOUNTING"]');
    expect(accountingToggle?.getAttribute('aria-expanded')).toBe('false');
    accountingToggle?.click();
    fixture?.detectChanges();
    expect(accountingToggle?.getAttribute('aria-expanded')).toBe('true');
    expect(accountingNavigation?.hidden).toBe(false);
    expect(accountingNavigation?.querySelector('a[title="Dashboard Akuntansi"]')).not.toBeNull();
    expect(element.querySelector('[aria-label="ACCOUNTING"] a[title="Pengaturan Akuntansi"]')).not.toBeNull();
    expect(element.querySelector('a[title="Harga per Kanal/Cabang"]')?.getAttribute('href')).toBe('/admin/pos/pricing');
    expect(element.querySelector('a[title="Kesiapan Layanan"]')?.getAttribute('href')).toBe('/admin/pos/readiness');
    expect(element.querySelector('a[title="Scorecard Supplier"]')?.getAttribute('href')).toBe('/admin/inventory-planning/suppliers');
    expect(element.querySelector('a[title="Data Karyawan"]')?.getAttribute('href')).toBe('/admin/hris/employees');
    expect(element.querySelector('a[title="Rekrutmen"]')?.getAttribute('href')).toBe('/admin/hris/recruitment');
    expect(element.querySelector('a[title="Pusat Kualitas Data"]')?.getAttribute('href')).toBe('/admin/data-quality');
    expect(element.querySelector('a[title="Riwayat Impor"]')?.getAttribute('href')).toBe('/admin/import-history');
    expect(element.querySelector('a[title="Onboarding/Offboarding"]')?.getAttribute('href')).toBe('/admin/hris/lifecycle');
    expect(element.querySelector('a[title="Dokumen"]')?.getAttribute('href')).toBe('/admin/hris/documents');
    expect(element.querySelector('a[title="Pelatihan"]')?.getAttribute('href')).toBe('/admin/hris/training');
    expect(element.querySelector('a[title="Laporan HR"]')?.getAttribute('href')).toBe('/admin/hris/reports');
    expect(element.querySelector('a[title="Persetujuan"]')?.getAttribute('href')).toBe('/admin/hris/approvals');
    expect(element.querySelector('a[title="Audit HR"]')?.getAttribute('href')).toBe('/admin/hris/audit');
    expect(element.querySelector('a[title="Organisasi"]')?.getAttribute('href')).toBe('/admin/hris/organization');
    expect(element.querySelector('a[title="Reimbursement"]')?.getAttribute('href')).toBe('/admin/hris/claims');
    expect(element.querySelector('a[title="Saldo Cuti"]')?.getAttribute('href')).toBe('/admin/hris/balances');
    expect(element.querySelector('a[title="Pengembangan"]')?.getAttribute('href')).toBe('/admin/hris/development');
    expect(element.querySelector('a[title="Payroll"]')?.getAttribute('href')).toBe('/admin/hris/payroll');
    expect(element.querySelectorAll('.nav-group-toggle')).toHaveLength(8);
    expect(element.querySelector('.nav-group-toggle')?.classList.contains('nav-label')).toBe(false);
    expect(element.querySelector('[aria-label="Toggle HRIS & PAYROLL"]')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('loads the cashier shift even when the warehouse list cannot be loaded', async () => {
    const getCurrentShift = vi.fn(() => of(null));
    await render(
      'cashier',
      defaultDailyReport,
      undefined,
      undefined,
      { getCurrentShift },
      {
        getPosWarehouses: () =>
          throwError(() => new HttpErrorResponse({ status: 503 })),
      },
    );

    expect(getCurrentShift).toHaveBeenCalledOnce();
  });

  it('does not request a cashier shift for customer accounts', async () => {
    const getCurrentShift = vi.fn(() => of(null));
    const getActivePromotions = vi.fn(() => of([]));
    await render('customer', defaultDailyReport, undefined, undefined, {
      getCurrentShift,
      getActivePromotions,
    });

    expect(getCurrentShift).not.toHaveBeenCalled();
    expect(getActivePromotions).not.toHaveBeenCalled();
  });

  it('sends a valid opening float and warehouse when starting a cashier shift', async () => {
    const openShift = vi.fn(() => of({
      id: '550e8400-e29b-41d4-a716-446655440088',
      openedAt: '2026-12-06T00:00:00.000Z',
      status: 'open',
    }));
    let fixture: ComponentFixture<CashierPage> | undefined;
    const element = await render('cashier', defaultDailyReport, undefined, (value) => {
      fixture = value;
    }, { openShift });
    const amountInput = element.querySelector<HTMLInputElement>('.cashier-shift-panel input');
    expect(amountInput).not.toBeNull();
    amountInput!.value = '25000';
    amountInput!.dispatchEvent(new Event('input'));
    fixture?.detectChanges();
    const openButton = element.querySelector<HTMLButtonElement>('.cashier-shift-panel button');
    expect(openButton?.disabled).toBe(false);
    openButton?.click();
    expect(openShift).toHaveBeenCalledWith({
      warehouseId: '550e8400-e29b-41d4-a716-446655440099',
      openingFloat: '25000',
    });
  });

  it('lets salesmen select an assigned customer without exposing admin menus', async () => {
    const element = await render('salesman');
    const items = Array.from(
      element.querySelectorAll('[aria-label="Navigasi utama"] .nav-item > span:nth-child(2)'),
    ).map((item) => item.textContent?.trim());

    expect(items).toEqual(['Sales', 'Notifikasi', 'HR Saya']);
    expect(element.querySelector('.checkout-button')).not.toBeNull();
    const customerSelect = element.querySelector<HTMLSelectElement>('.cart-customer-select select');
    expect(customerSelect).not.toBeNull();
    expect(customerSelect?.textContent).toContain('Customer Sales');
  });

  it('shows daily report API errors to administrators', async () => {
    const element = await render('admin', () =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 503,
            error: { message: 'Daily report service unavailable' },
          }),
      ),
    );

    expect(element.textContent).toContain('Daily report service unavailable');
  });
});
