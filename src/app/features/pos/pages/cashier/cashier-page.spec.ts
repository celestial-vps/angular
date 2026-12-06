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
import { PosApiService } from '../../../../core/data-access/pos-api.service';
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

  it('shows only Sales navigation to cashiers', async () => {
    const element = await render('cashier');
    const items = Array.from(
      element.querySelectorAll('[aria-label="Navigasi utama"] .nav-item > span:nth-child(2)'),
    ).map((item) => item.textContent?.trim());

    expect(items).toEqual(['Sales', 'HR Saya']);
  });

  it('gives customer accounts the same Sales-only navigation as cashiers', async () => {
    const element = await render('customer');
    const items = Array.from(
      element.querySelectorAll('[aria-label="Navigasi utama"] .nav-item > span:nth-child(2)'),
    ).map((item) => item.textContent?.trim());

    expect(items).toEqual(['Sales']);
    expect(element.querySelector('.profile-info small')?.textContent?.trim()).toBe('Customer');
    expect(element.textContent).toContain('Mode katalog');
    expect(element.textContent).toContain(
      'Pembuatan transaksi hanya tersedia untuk admin, kasir, dan salesman.',
    );
    expect(element.querySelector('.checkout-button')).toBeNull();
  });

  it('shows sales and separate admin navigation items to administrators', async () => {
    const element = await render('admin');
    const items = Array.from(
      element.querySelectorAll('[aria-label="Navigasi utama"] .nav-item > span:nth-child(2)'),
    ).map((item) => item.textContent?.trim());

    expect(items).toEqual([
      'Sales',
      'Customer',
      'Salesman',
      'Produk',
      'Kategori Produk',
      'Pengguna',
      'Role',
      'HRIS & Payroll',
      'Vendor',
      'Bahan Baku',
      'Peralatan',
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
      'Barang Rusak / Kedaluwarsa',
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
    ]);
  });

  it('lets salesmen select an assigned customer without exposing admin menus', async () => {
    const element = await render('salesman');
    const items = Array.from(
      element.querySelectorAll('[aria-label="Navigasi utama"] .nav-item > span:nth-child(2)'),
    ).map((item) => item.textContent?.trim());

    expect(items).toEqual(['Sales', 'HR Saya']);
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
