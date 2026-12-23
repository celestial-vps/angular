export interface AdminNavigationItem { label: string; path: string; icon: string; }
export interface AdminNavigationGroup { id: string; label: string; items: readonly AdminNavigationItem[]; }

/** Path prefix of the operational register modules; the sidebar adds them from the role menus in the database. */
export const OPERATIONAL_REGISTER_PATH_PREFIX = '/admin/operations/';

/**
 * Admin sidebar: the static groups plus the operational register modules readable by the role. Each module joins the
 * static group with the same label (navigation_menus.group_label); modules of unknown groups get one extra group.
 */
export function withOperationalRegisters(
  groups: readonly AdminNavigationGroup[],
  menuGroups: ReadonlyArray<{ label: string; items: ReadonlyArray<{ label: string; path: string; icon: string }> }>,
): AdminNavigationGroup[] {
  const known = new Set(groups.flatMap((group) => group.items.map((item) => item.path)));
  const byLabel = new Map<string, AdminNavigationItem[]>();
  for (const menuGroup of menuGroups) {
    for (const item of menuGroup.items) {
      if (!item.path.startsWith(OPERATIONAL_REGISTER_PATH_PREFIX) || known.has(item.path)) continue;
      known.add(item.path);
      const label = menuGroup.label.toLocaleUpperCase('id-ID');
      byLabel.set(label, [...(byLabel.get(label) ?? []), { label: item.label, path: item.path, icon: item.icon || '•' }]);
    }
  }
  const merged = groups.map((group) => {
    const extra = byLabel.get(group.label) ?? [];
    byLabel.delete(group.label);
    return extra.length ? { ...group, items: [...group.items, ...extra] } : group;
  });
  const others = [...byLabel.values()].flat();
  return others.length ? [...merged, { id: 'operational-registers', label: 'OPERASIONAL LAINNYA', items: others }] : merged;
}

/** Static sidebar groups for administrators. Shared by the sidebar and the command palette. */
export const ADMIN_NAVIGATION_GROUPS: readonly AdminNavigationGroup[] = [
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
      { label: 'Kompatibilitas Produk', path: '/admin/product-compatibilities', icon: '⇄' },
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
      { label: 'Replenishment & Draf PO', path: '/admin/inventory-replenishment', icon: 'R' },
      { label: 'Reservasi / Backorder', path: '/admin/inventory-planning/reservations', icon: 'R' },
      { label: 'Bin / Putaway', path: '/admin/inventory-planning/bins', icon: 'B' },
      { label: 'Kapasitas Gudang & Bin', path: '/admin/inventory-capacity', icon: 'K' },
      { label: 'Persetujuan Stok', path: '/inventory-approvals', icon: 'P' },
      { label: 'QC & Karantina', path: '/admin/inventory-operations/quality-control', icon: 'Q' },
      { label: 'Transfer Antar-Gudang', path: '/admin/inventory-operations/transfer-orders', icon: 'T' },
      { label: 'Cycle Count', path: '/admin/inventory-operations/cycle-count', icon: 'C' },
      { label: 'Lot / Serial & Recall', path: '/admin/inventory-operations/recall', icon: 'L' },
      { label: 'Picking / Pengiriman', path: '/admin/inventory-operations/fulfillment', icon: 'P' },
      { label: 'Pengiriman via Kurir', path: '/admin/carrier-shipments', icon: 'K' },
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
      { label: 'Penawaran Kerja', path: '/admin/hris/recruitment-offers', icon: 'P' },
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
      { label: 'Kebijakan & Dokumen HR', path: '/admin/hris/policies', icon: 'K' },
    ],
  },
  {
    id: 'hris-development', label: 'KINERJA & LAPORAN', items: [
      { label: 'KPI & Kinerja', path: '/admin/hris/kpi', icon: 'K' },
      { label: 'Kalibrasi Kinerja', path: '/admin/hris/performance-calibration', icon: 'K' },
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
      { label: 'Emisi Karbon', path: '/admin/sustainability/emissions', icon: '☁' },
      { label: 'Pusat Operasional', path: '/admin/store-operations', icon: '◉' },
      { label: 'Kasus Layanan & Pengumuman', path: '/admin/internal-workflows', icon: '✦' },
      { label: 'Biaya Operasional Cabang', path: '/admin/branch-operating-costs', icon: '⊖' },
    ],
  },
  {
    id: 'sales-operations', label: 'PENJUALAN & KASIR', items: [
      { label: 'Penawaran Penjualan', path: '/admin/sales-quotations', icon: 'Q' },
      { label: 'Register Kasir', path: '/admin/pos/registers', icon: 'R' },
      { label: 'Cek Harga', path: '/price-checker', icon: '₨' },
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
      { label: 'Aging Utang Usaha', path: '/admin/accounting/payables-aging', icon: '⌛' },
      { label: 'Rekonsiliasi Supplier', path: '/admin/accounting/supplier-finance', icon: '⇄' },
      { label: 'Beban Operasional', path: '/admin/accounting/expenses', icon: '⊖' },
      { label: 'Aset Tetap', path: '/admin/accounting/assets', icon: '▣' },
      { label: 'Pajak', path: '/admin/accounting/tax', icon: '%' },
      { label: 'PPh 23 Dipotong', path: '/admin/accounting/pph23', icon: '%' },
      { label: 'SPT Masa PPN', path: '/admin/accounting/vat', icon: '%' },
      { label: 'Pelaporan Pajak Manual', path: '/admin/accounting/tax-submissions', icon: '%' },
      { label: 'Tagihan Pemasok (Capture)', path: '/admin/accounting/supplier-invoices', icon: '▤' },
      { label: 'Konsolidasi Entitas', path: '/admin/accounting/consolidation', icon: '⊞' },
      { label: 'Eliminasi Antar-Perusahaan', path: '/admin/accounting/intercompany-eliminations', icon: '⇄' },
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
      { label: 'Tata Kelola Akses & Analitik', path: '/admin/governance-center', icon: 'G' },
      { label: 'Katalog API', path: '/admin/api-catalog', icon: 'A' },
      { label: 'Log Audit Aplikasi', path: '/admin/audit-logs', icon: '≡' },
      { label: 'Integrasi & Webhook', path: '/admin/integrations', icon: '↗' },
      { label: 'Marketplace & Kanal', path: '/admin/marketplace', icon: '▣' },
      { label: 'Pusat Kualitas Data', path: '/admin/data-quality', icon: '✓' },
      { label: 'Aturan Notifikasi', path: '/admin/notification-routing', icon: '♪' },
      { label: 'Riwayat Impor', path: '/admin/import-history', icon: '↻' },
    ],
  },
];
