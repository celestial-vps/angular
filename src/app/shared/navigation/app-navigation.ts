import { AfterViewInit, Component, ElementRef, EventEmitter, inject, OnInit, Output, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { UiButtonDirective } from '../ui/button/ui-button.directive';
import { BranchSelectionService } from '../../core/state/branch-selection.service';
import { NavigationMenuApiService, NavigationMenuGroup } from '../../core/data-access/navigation-menu-api.service';

const SIDEBAR_STATE_KEY = 'retail-pos.sidebar-state.v1';
interface SidebarState { expandedGroups: Record<string, boolean>; scrollTop: number; }
function readSidebarState(): SidebarState | null {
  try {
    const value = sessionStorage.getItem(SIDEBAR_STATE_KEY);
    return value ? JSON.parse(value) as SidebarState : null;
  } catch { return null; }
}

@Component({
  imports: [FormsModule, RouterLink, RouterLinkActive, UiButtonDirective],
  selector: 'app-navigation',
  template: `
    <aside class="sidebar" #sidebar (scroll)="rememberSidebarScroll($event)">
      <a class="brand" routerLink="/" aria-label="Beranda Kasir POS">
        <span class="brand-mark">K</span>
        <span>KASIR<span class="brand-dot">.</span></span>
      </a>
      <div class="store-switcher">
        @if (auth.user()?.role === 'admin') {
          <select [ngModel]="branchSelection.selectedBranchId() ?? ''" (ngModelChange)="selectBranch($event)" aria-label="Pilih cabang laporan">
            <option value="">Semua cabang yang diizinkan</option>
            @for (branch of branchSelection.branches(); track branch.id) {
              <option [value]="branch.id">{{ branch.name }}</option>
            }
          </select>
        }
        <span class="store-avatar">T</span>
        <span class="store-info"><strong>{{ branchSelection.selectedBranch()?.name ?? 'Semua cabang' }}</strong><small>Laporan dan data cabang</small></span>
        <span class="chevron">⌄</span>
      </div>

      <span class="nav-label">MENU UTAMA</span>
      <nav class="side-nav" aria-label="Navigasi utama">
        @if (auth.user()?.role === 'supplier') {
          <a class="nav-item" routerLink="/supplier/orders" routerLinkActive="nav-item-active" ariaCurrentWhenActive="page" title="Pesanan Pembelian">
            <span class="nav-icon">↙</span><span>Pesanan Pembelian</span><span class="nav-active-mark"></span>
          </a>
        } @else {
          <a
            class="nav-item"
            routerLink="/"
            routerLinkActive="nav-item-active"
            [routerLinkActiveOptions]="{ exact: true }"
            ariaCurrentWhenActive="page"
            title="Sales"
          >
            <span class="nav-icon">▦</span><span>Sales</span><span class="nav-active-mark"></span>
          </a>
        }
        <a class="nav-item nav-item-muted" routerLink="/chat" routerLinkActive="nav-item-active" ariaCurrentWhenActive="page" title="Chat">
          <span class="nav-icon">◉</span><span>Chat</span><span class="nav-active-mark"></span>
        </a>
        <a class="nav-item nav-item-muted" routerLink="/notifications" routerLinkActive="nav-item-active">
          <span class="nav-icon">♧</span><span>Notifikasi</span><span class="nav-active-mark"></span>
        </a>
        @if (auth.user()?.role !== 'admin' && auth.user()?.role !== 'supplier') {
          @for (group of roleNavigationGroups(); track group.groupKey) {
            @if (group.groupKey !== 'main') {
              <span class="nav-label">{{ group.label }}</span>
              @for (item of group.items; track item.menuKey) {
                <a class="nav-item nav-item-muted" [routerLink]="item.path" routerLinkActive="nav-item-active"
                  [routerLinkActiveOptions]="{ exact: true }" [title]="item.label">
                  <span class="nav-icon">{{ item.icon }}</span><span>{{ item.label }}</span><span class="nav-active-mark"></span>
                </a>
              }
            }
          }
        }
        @if (auth.user() && auth.user()?.role !== 'admin' && auth.user()?.role !== 'customer' && auth.user()?.role !== 'supplier') {
          <a class="nav-item nav-item-muted" routerLink="/my-hr/attendance" routerLinkActive="nav-item-active">
            <span class="nav-icon">◷</span><span>HR Saya</span><span class="nav-active-mark"></span>
          </a>
        }
        @if (auth.user()?.role !== 'admin' && hasPermission('branch.dashboard.view')) {
          <a class="nav-item nav-item-muted" routerLink="/branch-dashboard" routerLinkActive="nav-item-active">
            <span class="nav-icon">▦</span><span>Dashboard Cabang</span><span class="nav-active-mark"></span>
          </a>
        }
        @if (auth.user()?.role !== 'admin' && hasAnyPermission('inventory.approvals.view', 'inventory.approvals.decide')) {
          <a class="nav-item nav-item-muted" routerLink="/inventory-approvals" routerLinkActive="nav-item-active">
            <span class="nav-icon">P</span><span>Persetujuan Stok</span><span class="nav-active-mark"></span>
          </a>
        }
        @if (auth.user()?.role === 'admin') {
          @for (group of adminNavigationGroups; track group.id) {
            <button
              type="button"
              class="nav-group-toggle"
              [attr.aria-expanded]="isGroupExpanded(group.id)"
              [attr.aria-controls]="'navigation-' + group.id"
              [attr.aria-label]="'Toggle ' + group.label"
              [title]="group.label"
              (click)="toggleGroup(group.id)"
            >
              <span>{{ group.label }}</span>
              <span class="nav-group-compact" aria-hidden="true">{{ group.label.charAt(0) }}</span>
              <span aria-hidden="true">{{ isGroupExpanded(group.id) ? '⌃' : '⌄' }}</span>
            </button>
            <nav
              class="side-nav"
              [attr.aria-label]="group.label"
              [id]="'navigation-' + group.id"
              [hidden]="!isGroupExpanded(group.id)"
            >
              @for (item of group.items; track item.path) {
                <a
                  class="nav-item nav-item-muted"
                  [routerLink]="item.path"
                  routerLinkActive="nav-item-active"
                  [routerLinkActiveOptions]="{ exact: true }"
                  ariaCurrentWhenActive="page"
                  [title]="item.label"
                >
                  <span class="nav-icon">{{ item.icon }}</span>
                  <span>{{ item.label }}</span>
                  <span class="nav-active-mark"></span>
                </a>
              }
            </nav>
          }
        }
      </nav>

      <div class="sidebar-spacer"></div>
      <a class="nav-item nav-item-muted account-security-link" routerLink="/account/security" routerLinkActive="nav-item-active">
        <span class="nav-icon">◇</span><span>Keamanan Akun</span><span class="nav-active-mark"></span>
      </a>
      <div class="support-card">
        <span class="support-icon">✳</span>
        <strong>Butuh bantuan?</strong>
        <p>Tim kami siap membantu tokomu.</p>
        <a class="support-link" routerLink="/support">Buka tiket dukungan <span>→</span></a>
      </div>
      <button class="profile-button" type="button" (click)="logout.emit()" title="Keluar">
        <span class="profile-avatar">{{ initials(auth.user()?.name ?? 'K') }}</span>
        <span class="profile-info">
          <strong>{{ auth.user()?.name }}</strong>
          <small>
            {{
              auth.user()?.role === 'admin'
                ? 'Administrator'
                : auth.user()?.role === 'salesman'
                  ? 'Salesman'
                  : auth.user()?.role === 'customer'
                    ? 'Customer'
                    : auth.user()?.role === 'supplier'
                      ? 'Supplier'
                      : 'Kasir'
            }}
          </small>
        </span>
        <span class="profile-menu" aria-hidden="true">⋯</span>
      </button>
    </aside>
  `,
})
export class AppNavigation implements OnInit, AfterViewInit {
  protected readonly auth = inject(AuthService);
  protected readonly branchSelection = inject(BranchSelectionService);
  private readonly navigationApi = inject(NavigationMenuApiService);
  protected readonly roleNavigationGroups = signal<NavigationMenuGroup[]>([]);
  private readonly router = inject(Router);
  protected readonly adminNavigationGroups = [
    {
      id: 'master',
      label: 'DATA MASTER',
      items: [
        { label: 'Pencarian Global', path: '/admin/search', icon: '⌕' },
        { label: 'Customer', path: '/admin/customers', icon: '♙' },
        { label: 'Analitik Pelanggan RFM', path: '/admin/customer-analytics', icon: '▥' },
        { label: 'CRM & Kampanye', path: '/admin/crm-campaigns', icon: '✦' },
        { label: 'Privasi Pelanggan', path: '/admin/customer-privacy', icon: '◇' },
        { label: 'Salesman', path: '/admin/salesmen', icon: '♧' },
        { label: 'Produk', path: '/admin/products', icon: '◫' },
        { label: 'Product Variant', path: '/admin/product-variants', icon: '◇' },
        { label: 'Satuan & Konversi', path: '/admin/units', icon: '≡' },
        { label: 'Kategori Produk', path: '/admin/product-categories', icon: '▦' },
        { label: 'Pengguna', path: '/admin/users', icon: '♙' },
        { label: 'Cabang', path: '/admin/branches', icon: '⌂' },
        { label: 'Dashboard Cabang', path: '/branch-dashboard', icon: '▦' },
        { label: 'Role', path: '/admin/roles', icon: '⚙' },
        { label: 'Menu per Role', path: '/admin/navigation-menus', icon: 'M' },
      ],
    },
    {
      id: 'inventory', label: 'PERSEDIAAN & GUDANG', items: [
        { label: 'Stok & Multi-Gudang', path: '/admin/inventory', icon: 'I' },
        { label: 'Bahan Baku', path: '/admin/raw-materials', icon: 'B' },
        { label: 'Scanner Barcode', path: '/admin/inventory-scanner', icon: 'B' },
        { label: 'Perencanaan & Forecast', path: '/admin/inventory-planning/forecast', icon: 'F' },
        { label: 'Reservasi / Backorder', path: '/admin/inventory-planning/reservations', icon: 'R' },
        { label: 'Bin / Putaway', path: '/admin/inventory-planning/bins', icon: 'B' },
        { label: 'Persetujuan Stok', path: '/inventory-approvals', icon: 'P' },
        { label: 'QC & Karantina', path: '/admin/inventory-operations/quality-control', icon: 'Q' },
        { label: 'Transfer Antar-Gudang', path: '/admin/inventory-operations/transfer-orders', icon: 'T' },
        { label: 'Cycle Count', path: '/admin/inventory-operations/cycle-count', icon: 'C' },
        { label: 'Lot / Serial & Recall', path: '/admin/inventory-operations/recall', icon: 'L' },
        { label: 'Picking / Pengiriman', path: '/admin/inventory-operations/fulfillment', icon: 'P' },
        { label: 'Barang Rusak / Kedaluwarsa', path: '/admin/inventory-losses', icon: 'R' },
      ],
    },
    {
      id: 'procurement', label: 'PEMBELIAN & PEMASOK', items: [
        { label: 'Jadwal Kedatangan Pemasok', path: '/admin/supplier-delivery-appointments', icon: 'D' },
        { label: 'Permintaan Pembelian & RFQ', path: '/admin/purchase-requisitions', icon: 'R' },
        { label: 'Pembelian Bahan Baku', path: '/admin/purchases', icon: 'P' },
        { label: 'Pengadaan / PO', path: '/admin/inventory-operations/purchase-orders', icon: 'O' },
        { label: 'Vendor & Pemasok', path: '/admin/vendors', icon: 'V' },
        { label: 'Retur Supplier', path: '/admin/inventory-operations/supplier-returns', icon: 'R' },
        { label: 'Scorecard Supplier', path: '/admin/inventory-planning/suppliers', icon: 'S' },
      ],
    },
    {
      id: 'production', label: 'PRODUKSI', items: [
        { label: 'Antrean Pemeliharaan Peralatan', path: '/admin/equipment-maintenance-backlog', icon: 'M' },
        { label: 'Kalibrasi & Sertifikasi Alat', path: '/admin/equipment-calibrations', icon: 'K' },
        { label: 'Jadwal & Batch Produksi', path: '/admin/production', icon: 'P' },
        { label: 'Resep Produksi', path: '/admin/production-recipes', icon: 'R' },
        { label: 'Peralatan Produksi', path: '/admin/equipment', icon: 'A' },
      ],
    },
    {
      id: 'hris-people', label: 'KARYAWAN & REKRUTMEN', items: [
        { label: 'Data Karyawan', path: '/admin/hris/employees', icon: 'K' },
        { label: 'Direktori & Layanan Karyawan', path: '/admin/hris/employee-experience', icon: 'D' },
        { label: 'Rekrutmen', path: '/admin/hris/recruitment', icon: 'R' },
        { label: 'Onboarding / Offboarding', path: '/admin/hris/lifecycle', icon: 'O' },
        { label: 'Dokumen Karyawan', path: '/admin/hris/documents', icon: 'D' },
        { label: 'Organisasi', path: '/admin/hris/organization', icon: 'O' },
      ],
    },
    {
      id: 'hris-attendance', label: 'ABSENSI & SHIFT', items: [
        { label: 'Absensi', path: '/admin/hris/attendance', icon: 'A' },
        { label: 'Shift Kerja', path: '/admin/hris/shifts', icon: 'S' },
        { label: 'Perencanaan & Coverage Shift', path: '/admin/hris/workforce', icon: 'P' },
        { label: 'Tukar Shift / Persetujuan Tim', path: '/hris/shift-swaps', icon: 'T' },
        { label: 'Cuti', path: '/admin/hris/leave', icon: 'C' },
        { label: 'Saldo Cuti', path: '/admin/hris/balances', icon: 'S' },
        { label: 'Lembur', path: '/admin/hris/overtime', icon: 'L' },
        { label: 'Persetujuan HR', path: '/admin/hris/approvals', icon: 'P' },
      ],
    },
    {
      id: 'hris-payroll', label: 'PAYROLL & KLAIM', items: [
        { label: 'Payroll', path: '/admin/hris/payroll', icon: 'P' },
        { label: 'Payroll, Anggaran & Akuntansi', path: '/admin/hris/payroll-finance', icon: 'A' },
        { label: 'Reimbursement', path: '/admin/hris/claims', icon: 'R' },
      ],
    },
    {
      id: 'hris-development', label: 'KINERJA & LAPORAN', items: [
        { label: 'KPI & Kinerja', path: '/admin/hris/kpi', icon: 'K' },
        { label: 'Pelatihan', path: '/admin/hris/training', icon: 'P' },
        { label: 'Pengembangan', path: '/admin/hris/development', icon: 'P' },
        { label: 'Pengembangan & Tata Kelola HR', path: '/admin/hris/governance', icon: 'T' },
        { label: 'Laporan HR', path: '/admin/hris/reports', icon: 'L' },
        { label: 'Audit HR', path: '/admin/hris/audit', icon: 'A' },
      ],
    },
    {
      id: 'returns-service', label: 'RETUR & LAYANAN', items: [
        { label: 'Retur Penjualan', path: '/admin/sales-returns', icon: 'R' },
        { label: 'Garansi & Servis', path: '/admin/warranty-claims', icon: 'G' },
      ],
    },
    {
      id: 'store-operations',
      label: 'OPERASIONAL TOKO',
      items: [
        { label: 'Dashboard Limbah', path: '/admin/sustainability/waste', icon: '♻' },
        { label: 'Pusat Operasional', path: '/admin/store-operations', icon: '◉' },
        { label: 'Kasus Layanan & Pengumuman', path: '/admin/internal-workflows', icon: '✦' },
        { label: 'Biaya Operasional Cabang', path: '/admin/branch-operating-costs', icon: '⊖' },
      ],
    },
    {
      id: 'sales-operations', label: 'PENJUALAN & KASIR', items: [
        { label: 'Penawaran Penjualan', path: '/admin/sales-quotations', icon: 'Q' },
        { label: 'Register Kasir', path: '/admin/pos/registers', icon: 'R' },
        { label: 'Analitik Operasional POS', path: '/admin/pos/analytics', icon: 'A' },
        { label: 'Shift Kasir', path: '/admin/pos/shifts', icon: 'S' },
        { label: 'Rekonsiliasi Pembayaran', path: '/admin/pos/settlements', icon: 'R' },
        { label: 'Kas & Rekonsiliasi Bank', path: '/admin/pos-controls', icon: 'K' },
        { label: 'Antrean Offline', path: '/admin/pos/offline', icon: 'O' },
        { label: 'Serah Terima Penjualan', path: '/admin/pos/handoffs', icon: 'S' },
        { label: 'Tinjauan Risiko Transaksi', path: '/admin/pos/risk-review', icon: '!' },
        { label: 'Produktivitas Staf POS', path: '/admin/pos-productivity', icon: 'P' },
      ],
    },
    {
      id: 'sales-channels', label: 'PROMOSI & KANAL PENJUALAN', items: [
        { label: 'Pantauan Harga Kompetitor', path: '/admin/market-prices', icon: '↔' },
        { label: 'Promosi & Kupon', path: '/admin/pos/promotions', icon: '%' },
        { label: 'Kebijakan Loyalty', path: '/admin/pos/policies', icon: 'L' },
        { label: 'Hadiah Loyalty', path: '/admin/pos/loyalty-rewards', icon: 'H' },
        { label: 'Kartu Hadiah', path: '/admin/pos/gift-cards', icon: 'G' },
        { label: 'Harga per Kanal/Cabang', path: '/admin/pos/pricing', icon: 'H' },
        { label: 'Kesiapan Layanan', path: '/admin/pos/readiness', icon: 'K' },
        { label: 'Merchandising & Katalog POS', path: '/admin/pos-merchandising', icon: 'M' },
        { label: 'Pesanan Layanan, Sewa & Layaway', path: '/admin/pos-service-orders', icon: 'P' },
      ],
    },    {
      id: 'reports',
      label: 'LAPORAN',
      items: [
        { label: 'Perencanaan Bisnis', path: '/admin/business-planning', icon: '◫' },
        { label: 'Peta Risiko Bisnis', path: '/admin/business-risk', icon: '⚠' },
        { label: 'Penjualan', path: '/admin/reports/sales', icon: '↗' },
        { label: 'Pembelian', path: '/admin/reports/purchases', icon: '↙' },
        { label: 'Bahan Baku', path: '/admin/reports/raw-materials', icon: '◈' },
        { label: 'Peralatan', path: '/admin/reports/equipment', icon: '▤' },
        { label: 'Inventory Historis', path: '/admin/reports/inventory-history', icon: '◷' },
        { label: 'Audit Inventory', path: '/admin/inventory-planning/audit', icon: '≡' },
        { label: 'Laba Rugi', path: '/admin/reports/profit-loss', icon: '≋' },
        { label: 'Laporan Terjadwal', path: '/admin/reports/scheduled', icon: '◷' },
      ],
    },
    {
      id: 'accounting',
      label: 'ACCOUNTING',
      items: [
        { label: 'Dashboard Akuntansi', path: '/admin/accounting/dashboard', icon: '▦' },
        { label: 'Daftar Akun', path: '/admin/accounting/accounts', icon: '≡' },
        { label: 'Jurnal Umum', path: '/admin/accounting/journals', icon: '▤' },
        { label: 'Jurnal Berulang', path: '/admin/accounting/recurring-journals', icon: '◷' },
        { label: 'Kas & Bank', path: '/admin/accounting/cash-bank', icon: '◉' },
        { label: 'Penjualan', path: '/admin/accounting/sales', icon: '↗' },
        { label: 'Pembelian', path: '/admin/accounting/purchases', icon: '↙' },
        { label: 'Persediaan & HPP', path: '/admin/accounting/inventory', icon: '◈' },
        { label: 'Piutang Usaha', path: '/admin/accounting/receivables', icon: '↗' },
        { label: 'Utang Usaha', path: '/admin/accounting/payables', icon: '↙' },
        { label: 'Rekonsiliasi Supplier', path: '/admin/accounting/supplier-finance', icon: '⇄' },
        { label: 'Beban Operasional', path: '/admin/accounting/expenses', icon: '⊖' },
        { label: 'Aset Tetap', path: '/admin/accounting/assets', icon: '▣' },
        { label: 'Pajak', path: '/admin/accounting/tax', icon: '%' },
        { label: 'Laporan Keuangan', path: '/admin/accounting/reports', icon: '▧' },
        { label: 'Laba Rugi', path: '/admin/accounting/income-statement', icon: '≋' },
        { label: 'Neraca', path: '/admin/accounting/balance-sheet', icon: '⚖' },
        { label: 'Arus Kas', path: '/admin/accounting/cash-flow', icon: '⇄' },
        { label: 'Prakiraan & Skenario Keuangan', path: '/admin/accounting/cash-flow-forecast', icon: '◷' },
        { label: 'Buku Besar', path: '/admin/accounting/general-ledger', icon: '▤' },
        { label: 'Neraca Saldo', path: '/admin/accounting/trial-balance', icon: '⊞' },
        { label: 'Saldo Awal', path: '/admin/accounting/opening-balances', icon: '↥' },
        { label: 'Tutup Buku', path: '/admin/accounting/close', icon: '▣' },
        { label: 'Pengaturan, Kurs & Revaluasi', path: '/admin/accounting/settings', icon: '⚙' },
      ],
    },
    {
      id: 'governance',
      label: 'KUALITAS & IMPOR',
      items: [
        { label: 'Platform & Tata Kelola', path: '/admin/platform-governance', icon: '⚙' },
        { label: 'Log Audit Aplikasi', path: '/admin/audit-logs', icon: '≡' },
        { label: 'Integrasi & Webhook', path: '/admin/integrations', icon: '↗' },
        { label: 'Marketplace & Kanal', path: '/admin/marketplace', icon: '▣' },
        { label: 'Pusat Kualitas Data', path: '/admin/data-quality', icon: '✓' },
        { label: 'Riwayat Impor', path: '/admin/import-history', icon: '↻' },
      ],
    },
  ];
  private readonly savedSidebarState = readSidebarState();
  @ViewChild('sidebar') private sidebarElement?: ElementRef<HTMLElement>;
  protected readonly expandedGroups = signal<Record<string, boolean>>(
    Object.fromEntries(this.adminNavigationGroups.map((group) => [
      group.id,
      this.savedSidebarState?.expandedGroups?.[group.id] ??
        group.items.some(({ path }) => this.router.url === path || this.router.url.startsWith(`${path}/`)),
    ])),
  );

  @Output() readonly logout = new EventEmitter<void>();

  ngOnInit(): void {
    if (this.auth.user()?.role === 'admin') this.branchSelection.load();
    else {
      this.auth.loadPermissions().subscribe({ error: () => undefined });
      if (this.auth.user()?.role !== 'supplier') {
        this.navigationApi.getMyMenus().subscribe({ next: (groups) => this.roleNavigationGroups.set(groups), error: () => undefined });
      }
    }
  }

  ngAfterViewInit(): void {
    const scrollTop = this.savedSidebarState?.scrollTop ?? 0;
    if (scrollTop > 0) requestAnimationFrame(() => {
      if (this.sidebarElement) this.sidebarElement.nativeElement.scrollTop = scrollTop;
    });
  }

  protected hasPermission(permission: string): boolean {
    return this.auth.permissions()?.includes(permission) ?? false;
  }

  protected hasAnyPermission(...permissions: string[]): boolean {
    const granted = this.auth.permissions() ?? [];
    return permissions.some((permission) => granted.includes(permission));
  }

  protected selectBranch(branchId: string): void {
    this.branchSelection.select(branchId || null);
  }

  protected isGroupExpanded(groupId: string): boolean {
    return this.expandedGroups()[groupId] ?? false;
  }

  protected toggleGroup(groupId: string): void {
    this.expandedGroups.update((groups) => ({ ...groups, [groupId]: !groups[groupId] }));
    this.saveSidebarState(this.sidebarElement?.nativeElement.scrollTop ?? this.savedSidebarState?.scrollTop ?? 0);
  }

  protected rememberSidebarScroll(event: Event): void {
    this.saveSidebarState((event.currentTarget as HTMLElement).scrollTop);
  }

  private saveSidebarState(scrollTop: number): void {
    try {
      sessionStorage.setItem(SIDEBAR_STATE_KEY, JSON.stringify({ expandedGroups: this.expandedGroups(), scrollTop }));
    } catch { /* Session storage may be disabled. */ }
  }

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toLocaleUpperCase('id-ID');
  }
}
