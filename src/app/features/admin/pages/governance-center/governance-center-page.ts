import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  AccessReviewCampaign, AccessReviewDecision, AccessReviewItem, GovernanceAnalyticsApiService, KpiDefinition,
  KpiMetric, KpiValue, ProductAffinity, SalesAnomaly, SensitiveExportRequest, VendorPriceItemType, VendorPriceRow,
} from '../../../../core/data-access/governance-analytics-api.service';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

type Tab = 'access' | 'exports' | 'kpi' | 'anomalies' | 'affinity' | 'vendors';
interface ItemDraft { decision: AccessReviewDecision; note: string; }

const KPI_METRICS: ReadonlyArray<{ value: KpiMetric; label: string; money: boolean; percent: boolean }> = [
  { value: 'sales_net', label: 'Penjualan bersih', money: true, percent: false },
  { value: 'sales_count', label: 'Jumlah transaksi', money: false, percent: false },
  { value: 'average_order_value', label: 'Rata-rata nilai transaksi', money: true, percent: false },
  { value: 'units_sold', label: 'Unit terjual', money: false, percent: false },
  { value: 'gross_margin', label: 'Margin kotor', money: true, percent: false },
  { value: 'return_rate', label: 'Tingkat retur', money: false, percent: true },
];
const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, UiAdminShell, CurrencyPipe, DatePipe, DecimalPipe],
  selector: 'app-governance-center-page',
  templateUrl: './governance-center-page.html',
  styleUrl: './governance-center-page.scss',
})
export class GovernanceCenterPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly api = inject(GovernanceAnalyticsApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tabs: ReadonlyArray<{ key: Tab; label: string }> = [
    { key: 'access', label: 'Tinjauan Akses' },
    { key: 'exports', label: 'Ekspor Sensitif' },
    { key: 'kpi', label: 'KPI' },
    { key: 'anomalies', label: 'Anomali Penjualan' },
    { key: 'affinity', label: 'Afinitas Produk' },
    { key: 'vendors', label: 'Harga Vendor' },
  ];
  protected readonly metrics = KPI_METRICS;
  protected readonly tab = signal<Tab>('access');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  protected readonly campaigns = signal<AccessReviewCampaign[]>([]);
  protected readonly selectedCampaign = signal<AccessReviewCampaign | null>(null);
  protected readonly reviewItems = signal<AccessReviewItem[]>([]);
  protected readonly itemDrafts = signal<Record<string, ItemDraft>>({});
  protected readonly campaignDraft = signal({ name: '', dueAt: '' });

  protected readonly exportRequests = signal<SensitiveExportRequest[]>([]);
  protected readonly exportDraft = signal({ exportType: '', reason: '' });
  protected readonly decisionNote = signal('');

  protected readonly kpiDefinitions = signal<KpiDefinition[]>([]);
  protected readonly kpiValues = signal<KpiValue[]>([]);
  protected readonly kpiRange = signal({ from: isoDay(new Date(Date.now() - 29 * 86400000)), to: isoDay(new Date()) });
  protected readonly kpiDraft = signal<{ code: string; label: string; metric: KpiMetric; displayOrder: number }>({ code: '', label: '', metric: 'sales_net', displayOrder: 0 });

  protected readonly anomalies = signal<SalesAnomaly[]>([]);
  protected readonly affinity = signal<ProductAffinity[]>([]);
  protected readonly vendorType = signal<VendorPriceItemType>('product');
  protected readonly vendorPrices = signal<VendorPriceRow[]>([]);

  protected readonly currentUserId = (): string => String(this.auth.user()?.id ?? '');

  ngOnInit(): void { this.loadCampaigns(); }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab); this.errorMessage.set(''); this.successMessage.set('');
    if (tab === 'access') this.loadCampaigns();
    if (tab === 'exports') this.loadExports();
    if (tab === 'kpi') { this.loadKpiDefinitions(); this.loadKpiSummary(); }
    if (tab === 'anomalies') this.loadAnomalies();
    if (tab === 'affinity') this.loadAffinity();
    if (tab === 'vendors') this.loadVendorPrices();
  }

  // Access reviews
  protected loadCampaigns(): void {
    this.run(this.api.listAccessReviews(), (rows) => {
      this.campaigns.set(rows);
      const selected = this.selectedCampaign();
      if (selected) this.selectedCampaign.set(rows.find((row) => row.id === selected.id) ?? null);
    }, 'Daftar tinjauan akses tidak dapat dimuat.');
  }
  protected updateCampaignDraft(key: 'name' | 'dueAt', value: string): void { this.campaignDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected createCampaign(): void {
    const { name, dueAt } = this.campaignDraft();
    if (name.trim().length < 3) { this.errorMessage.set('Nama tinjauan minimal 3 karakter.'); return; }
    this.save(this.api.createAccessReview({ name: name.trim(), dueAt: dueAt ? new Date(`${dueAt}T23:59:59`).toISOString() : null }), () => {
      this.campaignDraft.set({ name: '', dueAt: '' }); this.successMessage.set('Tinjauan akses dibuat untuk semua pengguna aktif.'); this.loadCampaigns();
    }, 'Tinjauan akses tidak dapat dibuat.');
  }
  protected openCampaign(campaign: AccessReviewCampaign): void {
    this.selectedCampaign.set(campaign);
    this.run(this.api.listAccessReviewItems(campaign.id), (rows) => {
      this.reviewItems.set(rows);
      this.itemDrafts.set(Object.fromEntries(rows.map((row) => [row.id, { decision: row.decision ?? 'retain', note: row.decisionNote ?? '' }])));
    }, 'Item tinjauan tidak dapat dimuat.');
  }
  protected updateItemDraft(itemId: string, key: keyof ItemDraft, value: string): void {
    this.itemDrafts.update((drafts) => ({ ...drafts, [itemId]: { ...drafts[itemId], [key]: value } as ItemDraft }));
  }
  protected saveDecision(item: AccessReviewItem): void {
    const draft = this.itemDrafts()[item.id];
    if (!draft) return;
    this.save(this.api.decideAccessReviewItem(item.id, { decision: draft.decision, note: draft.note.trim() }), () => {
      this.successMessage.set(`Keputusan untuk ${item.name} tersimpan.`);
      const campaign = this.selectedCampaign();
      if (campaign) { this.openCampaign(campaign); this.loadCampaigns(); }
    }, 'Keputusan tidak dapat disimpan.');
  }
  protected pendingDecisionCount(): number { return this.reviewItems().filter((item) => !item.decision).length; }
  protected completeCampaign(): void {
    const campaign = this.selectedCampaign();
    if (!campaign) return;
    this.save(this.api.completeAccessReview(campaign.id), () => { this.successMessage.set('Tinjauan akses ditutup.'); this.loadCampaigns(); }, 'Tinjauan tidak dapat ditutup.');
  }

  // Sensitive exports
  protected loadExports(): void { this.run(this.api.listSensitiveExports(), (rows) => this.exportRequests.set(rows), 'Permintaan ekspor tidak dapat dimuat.'); }
  protected updateExportDraft(key: 'exportType' | 'reason', value: string): void { this.exportDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected submitExport(): void {
    const { exportType, reason } = this.exportDraft();
    if (!/^[a-z0-9_.-]{2,80}$/i.test(exportType.trim())) { this.errorMessage.set('Jenis ekspor hanya boleh huruf, angka, titik, garis bawah, atau strip (2-80 karakter).'); return; }
    if (reason.trim().length < 8) { this.errorMessage.set('Alasan ekspor minimal 8 karakter.'); return; }
    this.save(this.api.requestSensitiveExport({ exportType: exportType.trim(), reason: reason.trim() }), () => {
      this.exportDraft.set({ exportType: '', reason: '' }); this.successMessage.set('Permintaan ekspor diajukan dan menunggu persetujuan admin lain.'); this.loadExports();
    }, 'Permintaan ekspor tidak dapat diajukan.');
  }
  protected decideExport(request: SensitiveExportRequest, decision: 'approved' | 'rejected'): void {
    this.save(this.api.decideSensitiveExport(request.id, { decision, note: this.decisionNote().trim() }), () => {
      this.successMessage.set(decision === 'approved' ? 'Permintaan disetujui.' : 'Permintaan ditolak.'); this.loadExports();
    }, 'Keputusan ekspor tidak dapat disimpan.');
  }
  protected consumeExport(request: SensitiveExportRequest): void {
    if (!confirm(`Tandai persetujuan ekspor "${request.exportType}" sebagai terpakai? Tindakan ini tidak dapat dibatalkan.`)) return;
    this.save(this.api.consumeSensitiveExport(request.id), () => { this.successMessage.set('Persetujuan ekspor ditandai terpakai.'); this.loadExports(); }, 'Persetujuan tidak dapat dipakai.');
  }
  protected canDecide(request: SensitiveExportRequest): boolean { return request.status === 'pending' && request.requesterId !== this.currentUserId(); }
  protected canConsume(request: SensitiveExportRequest): boolean {
    return request.status === 'approved' && request.approverId !== this.currentUserId() && !!request.expiresAt && new Date(request.expiresAt) > new Date();
  }

  // KPI
  protected loadKpiDefinitions(): void { this.run(this.api.listKpis(), (rows) => this.kpiDefinitions.set(rows), 'Definisi KPI tidak dapat dimuat.'); }
  protected loadKpiSummary(): void {
    const { from, to } = this.kpiRange();
    if (!from || !to || to < from) { this.errorMessage.set('Rentang tanggal KPI tidak valid.'); return; }
    this.run(this.api.kpiSummary(from, to), (rows) => this.kpiValues.set(rows), 'Ringkasan KPI tidak dapat dimuat.');
  }
  protected updateKpiRange(key: 'from' | 'to', value: string): void { this.kpiRange.update((range) => ({ ...range, [key]: value })); }
  protected updateKpiDraft<K extends keyof ReturnType<typeof this.kpiDraft>>(key: K, value: ReturnType<typeof this.kpiDraft>[K]): void { this.kpiDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected createKpi(): void {
    const draft = this.kpiDraft();
    const code = draft.code.trim().toLowerCase();
    if (!/^[a-z0-9_-]{2,60}$/.test(code) || draft.label.trim().length < 2) { this.errorMessage.set('Kode (huruf kecil/angka/_/-) dan label KPI wajib diisi.'); return; }
    this.save(this.api.createKpi({ ...draft, code, label: draft.label.trim() }), () => {
      this.kpiDraft.set({ code: '', label: '', metric: 'sales_net', displayOrder: 0 }); this.successMessage.set('Definisi KPI tersimpan.'); this.loadKpiDefinitions(); this.loadKpiSummary();
    }, 'KPI tidak dapat disimpan.');
  }
  protected isMoney(metric: KpiMetric): boolean { return KPI_METRICS.find((item) => item.value === metric)?.money ?? false; }
  protected isPercent(metric: KpiMetric): boolean { return KPI_METRICS.find((item) => item.value === metric)?.percent ?? false; }
  protected metricLabel(metric: KpiMetric): string { return KPI_METRICS.find((item) => item.value === metric)?.label ?? metric; }

  // Analytics
  protected loadAnomalies(): void { this.run(this.api.listSalesAnomalies(), (rows) => this.anomalies.set(rows), 'Anomali penjualan tidak dapat dimuat.'); }
  protected loadAffinity(): void { this.run(this.api.listProductAffinity(), (rows) => this.affinity.set(rows), 'Afinitas produk tidak dapat dimuat.'); }
  protected setVendorType(type: VendorPriceItemType): void { this.vendorType.set(type); this.loadVendorPrices(); }
  protected loadVendorPrices(): void { this.run(this.api.vendorPriceComparison(this.vendorType()), (rows) => this.vendorPrices.set(rows), 'Perbandingan harga vendor tidak dapat dimuat.'); }
  protected cheapest(row: VendorPriceRow): boolean {
    const peers = this.vendorPrices().filter((item) => item.itemId === row.itemId);
    return peers.length > 1 && Number(row.unitCost) === Math.min(...peers.map((item) => Number(item.unitCost)));
  }
  protected num(value: number | string): number { return Number(value); }

  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }

  private run<T>(source: import('rxjs').Observable<T>, onNext: (value: T) => void, fallback: string): void {
    this.loading.set(true);
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => { this.loading.set(false); onNext(value); },
      error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, fallback)); },
    });
  }
  private save<T>(source: import('rxjs').Observable<T>, onNext: (value: T) => void, fallback: string): void {
    this.saving.set(true); this.errorMessage.set(''); this.successMessage.set('');
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => { this.saving.set(false); onNext(value); },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, fallback)); },
    });
  }
}
