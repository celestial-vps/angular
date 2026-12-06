import { Component, EventEmitter, inject, Output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { UiButtonDirective } from '../ui/button/ui-button.directive';

@Component({
  imports: [RouterLink, RouterLinkActive, UiButtonDirective],
  selector: 'app-navigation',
  template: `
    <aside class="sidebar">
      <a class="brand" routerLink="/" aria-label="Beranda Kasir POS">
        <span class="brand-mark">K</span>
        <span>KASIR<span class="brand-dot">.</span></span>
      </a>
      <div class="store-switcher">
        <span class="store-avatar">T</span>
        <span class="store-info"><strong>Toko Utama</strong><small>Cabang pusat</small></span>
        <span class="chevron">⌄</span>
      </div>

      <span class="nav-label">MENU UTAMA</span>
      <nav class="side-nav" aria-label="Navigasi utama">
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
        @if (auth.user() && auth.user()?.role !== 'admin' && auth.user()?.role !== 'customer') {
          <a class="nav-item nav-item-muted" routerLink="/my-hr/attendance" routerLinkActive="nav-item-active">
            <span class="nav-icon">◷</span><span>HR Saya</span><span class="nav-active-mark"></span>
          </a>
        }
        @if (auth.user()?.role === 'admin') {
          @for (group of adminNavigationGroups; track group.label) {
            <span class="nav-label">{{ group.label }}</span>
            <nav class="side-nav" [attr.aria-label]="group.label">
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
        <span class="support-link">Hubungi administrator <span>→</span></span>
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
                    : 'Kasir'
            }}
          </small>
        </span>
        <span class="profile-menu" aria-hidden="true">⋯</span>
      </button>
    </aside>
  `,
})
export class AppNavigation {
  protected readonly auth = inject(AuthService);
  protected readonly adminNavigationGroups = [
    {
      label: 'DATA MASTER',
      items: [
        { label: 'Customer', path: '/admin/customers', icon: '♙' },
        { label: 'Salesman', path: '/admin/salesmen', icon: '♧' },
        { label: 'Produk', path: '/admin/products', icon: '◫' },
        { label: 'Kategori Produk', path: '/admin/product-categories', icon: '▦' },
        { label: 'Pengguna', path: '/admin/users', icon: '♙' },
        { label: 'Role', path: '/admin/roles', icon: '⚙' },
        { label: 'HRIS & Payroll', path: '/admin/hris/employees', icon: '♙' },
        { label: 'Vendor', path: '/admin/vendors', icon: '▣' },
        { label: 'Bahan Baku', path: '/admin/raw-materials', icon: '◈' },
        { label: 'Peralatan', path: '/admin/equipment', icon: '▤' },
      ],
    },
    {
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
        { label: 'Barang Rusak / Kedaluwarsa', path: '/admin/inventory-losses', icon: '⊘' },
      ],
    },
    {
      label: 'POS & ORDER',
      items: [
        { label: 'Analitik Operasional POS', path: '/admin/pos/analytics', icon: '▥' },
        { label: 'Promosi & Kupon', path: '/admin/pos/promotions', icon: '%' },
        { label: 'Rekonsiliasi Pembayaran', path: '/admin/pos/settlements', icon: '⇄' },
        { label: 'Shift Kasir', path: '/admin/pos/shifts', icon: '◷' },
        { label: 'Antrean Offline', path: '/admin/pos/offline', icon: '↻' },
        { label: 'Kebijakan Loyalty', path: '/admin/pos/policies', icon: '⚙' },
        { label: 'Harga per Kanal/Cabang', path: '/admin/pos/pricing', icon: '↔' },
        { label: 'Kesiapan Layanan', path: '/admin/pos/readiness', icon: '◉' },
      ],
    },
    {
      label: 'LAPORAN',
      items: [
        { label: 'Penjualan', path: '/admin/reports/sales', icon: '↗' },
        { label: 'Pembelian', path: '/admin/reports/purchases', icon: '↙' },
        { label: 'Bahan Baku', path: '/admin/reports/raw-materials', icon: '◈' },
        { label: 'Peralatan', path: '/admin/reports/equipment', icon: '▤' },
        { label: 'Inventory Historis', path: '/admin/reports/inventory-history', icon: '◷' },
        { label: 'Scorecard Supplier', path: '/admin/inventory-planning/suppliers', icon: '★' },
        { label: 'Audit Inventory', path: '/admin/inventory-planning/audit', icon: '≡' },
        { label: 'Laba Rugi', path: '/admin/reports/profit-loss', icon: '≋' },
      ],
    },
    {
      label: 'ACCOUNTING',
      items: [
        { label: 'Dashboard Akuntansi', path: '/admin/accounting/dashboard', icon: '▦' },
        { label: 'Daftar Akun', path: '/admin/accounting/accounts', icon: '≡' },
        { label: 'Jurnal Umum', path: '/admin/accounting/journals', icon: '▤' },
        { label: 'Kas & Bank', path: '/admin/accounting/cash-bank', icon: '◉' },
        { label: 'Penjualan', path: '/admin/accounting/sales', icon: '↗' },
        { label: 'Pembelian', path: '/admin/accounting/purchases', icon: '↙' },
        { label: 'Persediaan & HPP', path: '/admin/accounting/inventory', icon: '◈' },
        { label: 'Piutang Usaha', path: '/admin/accounting/receivables', icon: '↗' },
        { label: 'Utang Usaha', path: '/admin/accounting/payables', icon: '↙' },
        { label: 'Beban Operasional', path: '/admin/accounting/expenses', icon: '⊖' },
        { label: 'Aset Tetap', path: '/admin/accounting/assets', icon: '▣' },
        { label: 'Pajak', path: '/admin/accounting/tax', icon: '%' },
        { label: 'Laporan Keuangan', path: '/admin/accounting/reports', icon: '▧' },
        { label: 'Laba Rugi', path: '/admin/accounting/income-statement', icon: '≋' },
        { label: 'Neraca', path: '/admin/accounting/balance-sheet', icon: '⚖' },
        { label: 'Arus Kas', path: '/admin/accounting/cash-flow', icon: '⇄' },
        { label: 'Buku Besar', path: '/admin/accounting/general-ledger', icon: '▤' },
        { label: 'Neraca Saldo', path: '/admin/accounting/trial-balance', icon: '⊞' },
        { label: 'Saldo Awal', path: '/admin/accounting/opening-balances', icon: '↥' },
        { label: 'Tutup Buku', path: '/admin/accounting/close', icon: '▣' },
        { label: 'Pengaturan Akuntansi', path: '/admin/accounting/settings', icon: '⚙' },
      ],
    },
  ];

  @Output() readonly logout = new EventEmitter<void>();

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toLocaleUpperCase('id-ID');
  }
}
