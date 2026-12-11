import { Component, EventEmitter, inject, OnInit, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { UiButtonDirective } from '../ui/button/ui-button.directive';
import { BranchSelectionService } from '../../core/state/branch-selection.service';

@Component({
  imports: [FormsModule, RouterLink, RouterLinkActive, UiButtonDirective],
  selector: 'app-navigation',
  template: `
    <aside class="sidebar">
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
        <a class="nav-item nav-item-muted" routerLink="/notifications" routerLinkActive="nav-item-active">
          <span class="nav-icon">♧</span><span>Notifikasi</span><span class="nav-active-mark"></span>
        </a>
        @if (auth.user() && auth.user()?.role !== 'admin' && auth.user()?.role !== 'customer' && auth.user()?.role !== 'supplier') {
          <a class="nav-item nav-item-muted" routerLink="/my-hr/attendance" routerLinkActive="nav-item-active">
            <span class="nav-icon">◷</span><span>HR Saya</span><span class="nav-active-mark"></span>
          </a>
        }
        @if (['manager', 'branch_manager', 'supervisor'].includes(auth.user()?.role ?? '')) {
          <a class="nav-item nav-item-muted" routerLink="/branch-dashboard" routerLinkActive="nav-item-active">
            <span class="nav-icon">▦</span><span>Dashboard Cabang</span><span class="nav-active-mark"></span>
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
export class AppNavigation implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly branchSelection = inject(BranchSelectionService);
  private readonly router = inject(Router);
  protected readonly adminNavigationGroups = [
    {
      id: 'master',
      label: 'DATA MASTER',
      items: [
        { label: 'Pencarian Global', path: '/admin/search', icon: '⌕' },
        { label: 'Customer', path: '/admin/customers', icon: '♙' },
        { label: 'Analitik Pelanggan RFM', path: '/admin/customer-analytics', icon: '▥' },
        { label: 'Privasi Pelanggan', path: '/admin/customer-privacy', icon: '◇' },
        { label: 'Salesman', path: '/admin/salesmen', icon: '♧' },
        { label: 'Produk', path: '/admin/products', icon: '◫' },
        { label: 'Kategori Produk', path: '/admin/product-categories', icon: '▦' },
        { label: 'Pengguna', path: '/admin/users', icon: '♙' },
        { label: 'Cabang', path: '/admin/branches', icon: '⌂' },
        { label: 'Dashboard Cabang', path: '/branch-dashboard', icon: '▦' },
        { label: 'Role', path: '/admin/roles', icon: '⚙' },
        { label: 'Vendor', path: '/admin/vendors', icon: '▣' },
        { label: 'Bahan Baku', path: '/admin/raw-materials', icon: '◈' },
        { label: 'Peralatan', path: '/admin/equipment', icon: '▤' },
      ],
    },
    {
      id: 'hris',
      label: 'HRIS & PAYROLL',
      items: [
        { label: 'Data Karyawan', path: '/admin/hris/employees', icon: '♙' },
        { label: 'Direktori & Layanan Karyawan', path: '/admin/hris/employee-experience', icon: '♧' },
        { label: 'Pengembangan & Tata Kelola HR', path: '/admin/hris/governance', icon: '◎' },
        { label: 'Absensi', path: '/admin/hris/attendance', icon: '◷' },
        { label: 'Shift Kerja', path: '/admin/hris/shifts', icon: '◴' },
        { label: 'Perencanaan & Coverage Shift', path: '/admin/hris/workforce', icon: '▦' },
        { label: 'Tukar Shift Saya / Persetujuan Tim', path: '/hris/shift-swaps', icon: '⇄' },
        { label: 'Cuti', path: '/admin/hris/leave', icon: '◷' },
        { label: 'Lembur', path: '/admin/hris/overtime', icon: '◴' },
        { label: 'Payroll', path: '/admin/hris/payroll', icon: '▤' },
        { label: 'Payroll & Akuntansi', path: '/admin/hris/payroll-finance', icon: '⇄' },
        { label: 'KPI', path: '/admin/hris/kpi', icon: '▥' },
        { label: 'Rekrutmen', path: '/admin/hris/recruitment', icon: '♙' },
        { label: 'Onboarding/Offboarding', path: '/admin/hris/lifecycle', icon: '↔' },
        { label: 'Dokumen', path: '/admin/hris/documents', icon: '▤' },
        { label: 'Pelatihan', path: '/admin/hris/training', icon: '▧' },
        { label: 'Laporan HR', path: '/admin/hris/reports', icon: '▥' },
        { label: 'Persetujuan', path: '/admin/hris/approvals', icon: '✓' },
        { label: 'Audit HR', path: '/admin/hris/audit', icon: '≡' },
        { label: 'Organisasi', path: '/admin/hris/organization', icon: '♧' },
        { label: 'Reimbursement', path: '/admin/hris/claims', icon: '↙' },
        { label: 'Saldo Cuti', path: '/admin/hris/balances', icon: '◷' },
        { label: 'Pengembangan', path: '/admin/hris/development', icon: '↗' },
      ],
    },
    {
      id: 'transactions',
      label: 'TRANSAKSI',
      items: [
        { label: 'Pembelian Bahan Baku', path: '/admin/purchases', icon: '↙' },
        { label: 'Inventory Multi-Gudang', path: '/admin/inventory', icon: '▦' },
        { label: 'Scanner Barcode', path: '/admin/inventory-scanner', icon: '⌕' },
        { label: 'Perencanaan & Forecast', path: '/admin/inventory-planning/forecast', icon: '↗' },
        { label: 'Reservasi / Backorder', path: '/admin/inventory-planning/reservations', icon: '◷' },
        { label: 'Bin / Putaway', path: '/admin/inventory-planning/bins', icon: '▣' },
        { label: 'Persetujuan Inventory', path: '/admin/inventory-approvals', icon: '✓' },
        { label: 'Pengadaan / PO', path: '/admin/inventory-operations/purchase-orders', icon: '↙' },
        { label: 'QC & Karantina', path: '/admin/inventory-operations/quality-control', icon: '✓' },
        { label: 'Transfer Antar-Gudang', path: '/admin/inventory-operations/transfer-orders', icon: '⇄' },
        { label: 'Retur Supplier', path: '/admin/inventory-operations/supplier-returns', icon: '↩' },
        { label: 'Cycle Count', path: '/admin/inventory-operations/cycle-count', icon: '◷' },
        { label: 'Lot / Serial & Recall', path: '/admin/inventory-operations/recall', icon: '⌕' },
        { label: 'Picking / Pengiriman', path: '/admin/inventory-operations/fulfillment', icon: '⇢' },
        { label: 'Retur Penjualan', path: '/admin/sales-returns', icon: '↩' },
        { label: 'Garansi & Servis', path: '/admin/warranty-claims', icon: '⚒' },
        { label: 'Barang Rusak / Kedaluwarsa', path: '/admin/inventory-losses', icon: '⊘' },
      ],
    },
    {
      id: 'store-operations',
      label: 'OPERASIONAL TOKO',
      items: [
        { label: 'Pusat Operasional', path: '/admin/store-operations', icon: '◉' },
        { label: 'Kasus Layanan & Pengumuman', path: '/admin/internal-workflows', icon: '✦' },
        { label: 'Biaya Operasional Cabang', path: '/admin/branch-operating-costs', icon: '⊖' },
      ],
    },
    {
      id: 'pos',
      label: 'POS & ORDER',
      items: [
        { label: 'Analitik Operasional POS', path: '/admin/pos/analytics', icon: '▥' },
        { label: 'Promosi & Kupon', path: '/admin/pos/promotions', icon: '%' },
        { label: 'Rekonsiliasi Pembayaran', path: '/admin/pos/settlements', icon: '⇄' },
        { label: 'Shift Kasir', path: '/admin/pos/shifts', icon: '◷' },
        { label: 'Kas & Rekonsiliasi Bank', path: '/admin/pos-controls', icon: '▤' },
        { label: 'Antrean Offline', path: '/admin/pos/offline', icon: '↻' },
        { label: 'Kebijakan Loyalty', path: '/admin/pos/policies', icon: '⚙' },
        { label: 'Harga per Kanal/Cabang', path: '/admin/pos/pricing', icon: '↔' },
        { label: 'Kesiapan Layanan', path: '/admin/pos/readiness', icon: '◉' },
        { label: 'Merchandising & Katalog POS', path: '/admin/pos-merchandising', icon: '◫' },
        { label: 'Pesanan Layanan, Sewa & Layaway', path: '/admin/pos-service-orders', icon: '⌂' },
        { label: 'Produktivitas Staf POS', path: '/admin/pos-productivity', icon: '▥' },
      ],
    },
    {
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
        { label: 'Scorecard Supplier', path: '/admin/inventory-planning/suppliers', icon: '★' },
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
        { label: 'Prakiraan Arus Kas', path: '/admin/accounting/cash-flow-forecast', icon: '◷' },
        { label: 'Buku Besar', path: '/admin/accounting/general-ledger', icon: '▤' },
        { label: 'Neraca Saldo', path: '/admin/accounting/trial-balance', icon: '⊞' },
        { label: 'Saldo Awal', path: '/admin/accounting/opening-balances', icon: '↥' },
        { label: 'Tutup Buku', path: '/admin/accounting/close', icon: '▣' },
        { label: 'Pengaturan Akuntansi', path: '/admin/accounting/settings', icon: '⚙' },
      ],
    },
    {
      id: 'governance',
      label: 'KUALITAS & IMPOR',
      items: [
        { label: 'Platform & Tata Kelola', path: '/admin/platform-governance', icon: '⚙' },
        { label: 'Integrasi & Webhook', path: '/admin/integrations', icon: '↗' },
        { label: 'Marketplace & Kanal', path: '/admin/marketplace', icon: '▣' },
        { label: 'Pusat Kualitas Data', path: '/admin/data-quality', icon: '✓' },
        { label: 'Riwayat Impor', path: '/admin/import-history', icon: '↻' },
      ],
    },
  ];
  protected readonly expandedGroups = signal<Record<string, boolean>>(
    Object.fromEntries(this.adminNavigationGroups.map((group) => [
      group.id,
      group.items.some(({ path }) => this.router.url === path || this.router.url.startsWith(`${path}/`)),
    ])),
  );

  @Output() readonly logout = new EventEmitter<void>();

  ngOnInit(): void {
    if (this.auth.user()?.role === 'admin') this.branchSelection.load();
  }

  protected selectBranch(branchId: string): void {
    this.branchSelection.select(branchId || null);
  }

  protected isGroupExpanded(groupId: string): boolean {
    return this.expandedGroups()[groupId] ?? false;
  }

  protected toggleGroup(groupId: string): void {
    this.expandedGroups.update((groups) => ({ ...groups, [groupId]: !groups[groupId] }));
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
