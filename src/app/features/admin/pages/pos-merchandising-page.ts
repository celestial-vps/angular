import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchApiService } from '../../../core/data-access/branch-api.service';
import { PosMerchandisingApiService } from '../../../core/data-access/pos-merchandising-api.service';
import { StoreBranch } from '../../../shared/models/branch.models';
import {
  BranchProductStatus,
  CatalogPreviewProduct,
  DisplayStock,
  DisplayStockType,
  MarkdownPolicy,
  MerchandisingProduct,
  ProductSubstitute,
  QualityHold,
  readinessChecklistLabels,
  ShelfInspection,
  ShelfLayout,
} from '../../../shared/models/pos-merchandising.models';
import { UiAdminShell } from '../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../shared/utils/api-error-message';
import { formatMoney } from '../../../shared/utils/format-money';

type MerchandisingSection = 'availability' | 'quality' | 'display' | 'markdown' | 'substitutes' | 'shelves' | 'readiness' | 'preview';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
  selector: 'app-pos-merchandising-page',
  template: `
    <app-admin-shell
      title="Merchandising & katalog POS"
      description="Kelola status jual per cabang, quality hold, stok display, markdown, substitusi, rak, kesiapan produk, dan pratinjau kasir."
      eyebrow="KATALOG & MERCHANDISING"
      [errorMessage]="errorMessage()"
      [successMessage]="successMessage()"
      (logout)="logout()"
      (dismissError)="errorMessage.set('')"
      (dismissSuccess)="successMessage.set('')"
    >
      <section class="admin-section merchandising-page">
        <div class="scope-row">
          <label>Cabang
            <select name="branch" [(ngModel)]="branchId" (ngModelChange)="onBranchChanged()">
              <option value="">Pilih cabang</option>
              @for (branch of branches(); track branch.id) {
                <option [value]="branch.id">{{ branch.code }} · {{ branch.name }}</option>
              }
            </select>
          </label>
          <label>Produk
            <select name="product" [(ngModel)]="productId" (ngModelChange)="onProductChanged()">
              <option value="">Pilih produk</option>
              @for (product of products(); track product.id) {
                <option [value]="product.id">{{ product.sku }} · {{ product.name }}</option>
              }
            </select>
          </label>
          <button type="button" class="quiet-button" [disabled]="loading()" (click)="load()">Muat ulang</button>
        </div>
        <div class="section-tabs" role="tablist" aria-label="Fitur merchandising POS">
          @for (item of sections; track item.id) {
            <button type="button" role="tab" [attr.aria-selected]="section() === item.id"
              [class.selected]="section() === item.id" (click)="section.set(item.id)">{{ item.label }}</button>
          }
        </div>

        @if (loading()) { <p class="empty-state">Memuat data cabang…</p> }
        @if (!branchId) { <p class="empty-state">Pilih cabang untuk mengelola katalog POS.</p> }

        @if (branchId && !loading() && section() === 'availability') {
          <section class="feature-panel">
            <h2>Status jual per cabang</h2>
            <p class="hint">Hold dan discontinued otomatis diblokir pada checkout. Perubahan dicatat ke riwayat immutable.</p>
            @if (selectedProduct(); as product) {
              <form class="form-grid" (ngSubmit)="saveStatus()">
                <label>Status
                  <select name="status" [(ngModel)]="statusDraft.status">
                    <option value="sellable">Sellable</option><option value="hold">Hold</option>
                    <option value="clearance">Clearance</option><option value="discontinued">Discontinued</option>
                  </select>
                </label>
                @if (statusDraft.status === 'clearance') {
                  <label>Harga markdown ({{ formatMoney(product.salePrice) }} reguler)
                    <input name="markdownPrice" type="number" min="0.01" step="0.01" required [(ngModel)]="statusDraft.markdownPrice">
                  </label>
                }
                <label class="wide-field">Alasan perubahan<input name="statusReason" required minlength="3" maxlength="500" [(ngModel)]="statusDraft.reason"></label>
                <button type="submit" [disabled]="busy()">Simpan status</button>
                <button type="button" class="quiet-button" (click)="loadHistory(product)">Riwayat</button>
              </form>
            } @else { <p class="empty-state">Pilih produk untuk mengubah status jual.</p> }
            <div class="table-wrap"><table>
              <thead><tr><th>SKU / Produk</th><th>Status</th><th>Harga reguler</th><th>Markdown</th><th>Display</th><th>Catatan</th></tr></thead>
              <tbody>@for (product of branchProducts(); track product.productId) {
                <tr (click)="selectProductId(product.productId)" [class.active-row]="productId === product.productId">
                  <td>{{ product.sku }} · {{ product.name }}</td><td><span class="status-tag" [class]="statusClass(product.status)">{{ product.status }}</span></td>
                  <td>{{ formatMoney(product.salePrice) }}</td><td>{{ product.markdownPrice === null ? '—' : formatMoney(product.markdownPrice) }}</td>
                  <td>{{ product.displayQuantity ?? 0 }}</td><td>{{ product.note || '—' }}</td>
                </tr>
              } @empty { <tr><td colspan="6">Produk tidak ditemukan.</td></tr> }</tbody>
            </table></div>
            @if (statusHistory().length) {
              <h3>Riwayat perubahan</h3><ul class="history-list">@for (entry of statusHistory(); track entry.id) {
                <li>{{ entry.changedAt | date:'medium' }} · {{ entry.previousStatus || '—' }} → {{ entry.newStatus }}
                  · {{ entry.markdownPrice === null ? '' : formatMoney(entry.markdownPrice) }} · {{ entry.reason }}</li>
              }</ul>
            }
          </section>
        }

        @if (branchId && !loading() && section() === 'quality') {
          <section class="feature-panel">
            <h2>Quality hold sementara</h2>
            <p class="hint">Kasir dapat mengajukan barang damage, sample, atau display. Hold baru memblokir checkout setelah disetujui admin.</p>
            <form class="form-grid" (ngSubmit)="createHold()">
              <label>Jenis stok<select name="holdCondition" [(ngModel)]="holdDraft.itemCondition">
                <option value="damage">Rusak</option><option value="sample">Sample</option><option value="display">Display</option>
              </select></label>
              <label>Jumlah<input name="holdQuantity" type="number" min="0.001" step="0.001" required [(ngModel)]="holdDraft.quantity"></label>
              <label class="wide-field">Alasan<input name="holdReason" required minlength="3" maxlength="500" [(ngModel)]="holdDraft.reason"></label>
              <button type="submit" [disabled]="busy() || !productId">Ajukan hold</button>
            </form>
            <div class="table-wrap"><table>
              <thead><tr><th>Produk</th><th>Jenis</th><th>Qty</th><th>Status</th><th>Alasan</th><th>Aksi</th></tr></thead>
              <tbody>@for (hold of holds(); track hold.id) {
                <tr><td>{{ hold.sku }} · {{ hold.productName }}</td><td>{{ hold.itemCondition }}</td><td>{{ hold.quantity }}</td>
                  <td>{{ hold.status }}</td><td>{{ hold.reason }}</td><td class="actions">
                    @if (hold.status === 'pending') {
                      <button type="button" [disabled]="busy()" (click)="decideHold(hold, 'approved')">Setujui</button>
                      <button type="button" class="quiet-button" [disabled]="busy()" (click)="decideHold(hold, 'rejected')">Tolak</button>
                    } @else if (hold.status === 'approved') {
                      <button type="button" class="quiet-button" [disabled]="busy()" (click)="decideHold(hold, 'cleared')">Bersihkan</button>
                    } @else { — }
                  </td></tr>
              } @empty { <tr><td colspan="6">Belum ada pengajuan quality hold.</td></tr> }</tbody>
            </table></div>
          </section>
        }

        @if (branchId && !loading() && section() === 'display') {
          <section class="feature-panel">
            <h2>Stok display / demo</h2>
            <p class="hint">Display dan unit demo dicatat terpisah satu sama lain serta tidak dihitung sebagai stok yang dapat dijual.</p>
            <form class="form-grid" (ngSubmit)="saveDisplayStock()">
              <label>Jenis stok
                <select name="displayStockType" [(ngModel)]="displayDraft.stockType" (ngModelChange)="onDisplayTypeChanged($event)">
                  <option value="display">Display</option><option value="demo">Demo</option>
                </select>
              </label>
              <label>Jumlah<input name="displayQuantity" type="number" min="0" step="0.001" required [(ngModel)]="displayDraft.quantity"></label>
              <label class="wide-field">Catatan<input name="displayNote" maxlength="500" [(ngModel)]="displayDraft.note"></label>
              <button type="submit" [disabled]="busy() || !productId">Simpan stok display/demo</button>
            </form>
            <div class="table-wrap"><table><thead><tr><th>Produk</th><th>Jenis stok</th><th>Qty</th><th>Catatan</th><th>Diperbarui</th></tr></thead>
              <tbody>@for (stock of displayStock(); track stock.productId + stock.stockType) {
                <tr><td>{{ stock.sku }} · {{ stock.name }}</td><td>{{ stock.stockType }}</td><td>{{ stock.quantity }}</td><td>{{ stock.note || '—' }}</td><td>{{ stock.updatedAt | date:'short' }}</td></tr>
              } @empty { <tr><td colspan="5">Belum ada stok display/demo terdaftar.</td></tr> }</tbody>
            </table></div>
          </section>
        }

        @if (branchId && !loading() && section() === 'markdown') {
          <section class="feature-panel">
            <h2>Kebijakan markdown internal</h2>
            <p class="hint">Batas markdown dan margin divalidasi saat produk diberi status clearance. Perubahan kebijakan hanya untuk cabang terpilih.</p>
            <form class="form-grid" (ngSubmit)="savePolicy()">
              <label>Markdown maksimum %<input name="maxMarkdown" type="number" min="0" max="100" step="0.01" required [(ngModel)]="policyDraft.maxMarkdownPercent"></label>
              <label>Margin minimum %<input name="minMargin" type="number" min="0" max="100" step="0.01" required [(ngModel)]="policyDraft.minimumMarginPercent"></label>
              <label>Ambang persetujuan %<input name="approvalThreshold" type="number" min="0" max="100" step="0.01" required [(ngModel)]="policyDraft.approvalThresholdPercent"></label>
              <button type="submit" [disabled]="busy()">Simpan kebijakan</button>
            </form>
          </section>
        }

        @if (branchId && !loading() && section() === 'substitutes') {
          <section class="feature-panel">
            <h2>Produk pengganti yang disetujui</h2>
            <form class="form-grid" (ngSubmit)="createSubstitute()">
              <label>Produk pengganti
                <select name="substituteProduct" [(ngModel)]="substituteDraft.substituteProductId">
                  <option value="">Pilih produk pengganti</option>
                  @for (product of products(); track product.id) { <option [value]="product.id">{{ product.sku }} · {{ product.name }}</option> }
                </select>
              </label>
              <label class="wide-field">Alasan / petunjuk kasir<input name="substituteReason" required maxlength="500" [(ngModel)]="substituteDraft.reason"></label>
              <button type="submit" [disabled]="busy() || !productId || !substituteDraft.substituteProductId">Setujui pengganti</button>
            </form>
            <div class="table-wrap"><table><thead><tr><th>Produk asal</th><th>Pengganti</th><th>Alasan</th><th>Status</th><th></th></tr></thead>
              <tbody>@for (item of substitutes(); track item.id) {
                <tr><td>{{ item.productSku }} · {{ item.productName }}</td><td>{{ item.substituteSku }} · {{ item.substituteName }}</td>
                  <td>{{ item.reason }}</td><td>{{ item.active ? 'Disetujui' : 'Nonaktif' }}</td>
                  <td>@if (item.active) { <button type="button" class="quiet-button" (click)="deactivateSubstitute(item)">Nonaktifkan</button> }</td></tr>
              } @empty { <tr><td colspan="5">Belum ada produk pengganti.</td></tr> }</tbody>
            </table></div>
          </section>
        }

        @if (branchId && !loading() && section() === 'shelves') {
          <section class="feature-panel">
            <h2>Layout rak & inspeksi</h2>
            <form class="form-grid" (ngSubmit)="createLayout()">
              <label>Nama layout<input name="layoutName" required maxlength="120" [(ngModel)]="layoutDraft.name"></label>
              <label>Zona<input name="layoutZone" required maxlength="120" [(ngModel)]="layoutDraft.zone"></label>
              <label>Rak<input name="layoutShelf" required maxlength="80" [(ngModel)]="layoutDraft.shelf"></label>
              <label>Posisi<input name="layoutPosition" required maxlength="80" [(ngModel)]="layoutDraft.position"></label>
              <label>Facing<input name="layoutFacings" type="number" min="1" max="500" [(ngModel)]="layoutDraft.facings"></label>
              <button type="submit" [disabled]="busy() || !productId">Simpan layout produk</button>
            </form>
            <div class="table-wrap"><table><thead><tr><th>Layout</th><th>Zona</th><th>Penempatan</th><th>Inspeksi</th></tr></thead>
              <tbody>@for (layout of layouts(); track layout.id) {
                <tr><td>{{ layout.name }}</td><td>{{ layout.zone }}</td>
                  <td>@for (placement of layout.placements; track $index) { <span>{{ productName(placement.productId) }} · {{ placement.shelf }}/{{ placement.position }} ({{ placement.facings }})</span> }</td>
                  <td><button type="button" (click)="inspectLayout(layout)">Catat inspeksi</button><button type="button" class="quiet-button" (click)="loadInspections(layout)">Riwayat</button></td></tr>
              } @empty { <tr><td colspan="4">Belum ada layout rak.</td></tr> }</tbody>
            </table></div>
            @if (selectedLayout()) {
              <h3>Checklist inspeksi: {{ selectedLayout()?.name }}</h3>
              <div class="check-grid">@for (item of inspectionDraft; track item.label) {
                <label><input type="checkbox" [checked]="item.passed" (change)="toggleInspection(item.label, $any($event.target).checked)">{{ item.label }}</label>
              }</div>
              <label class="notes-field">Catatan<textarea rows="2" [(ngModel)]="inspectionNotes" name="inspectionNotes"></textarea></label>
              <button type="button" [disabled]="busy()" (click)="saveInspection()">Simpan inspeksi</button>
            }
            @if (inspections().length) { <ul class="history-list">@for (inspection of inspections(); track inspection.id) {
              <li>{{ inspection.inspectedAt | date:'medium' }} · {{ completedCount(inspection) }}/{{ inspection.checklist.length }} checklist terpenuhi · {{ inspection.notes || '—' }}</li>
            }</ul> }
          </section>
        }

        @if (branchId && !loading() && section() === 'readiness') {
          <section class="feature-panel">
            <h2>Kesiapan produk baru</h2>
            <p class="hint">Checklist disimpan per produk dan cabang sebelum produk mulai dijual.</p>
            @if (selectedProduct()) {
              <div class="check-grid">@for (entry of readinessEntries(); track entry.key) {
                <label><input type="checkbox" [checked]="entry.done" (change)="setReadinessEntry(entry.key, $any($event.target).checked)">{{ entry.label }}</label>
              }</div>
              <button type="button" [disabled]="busy()" (click)="saveReadiness()">Simpan checklist kesiapan</button>
            } @else { <p class="empty-state">Pilih produk untuk mengelola kesiapan.</p> }
          </section>
        }

        @if (branchId && !loading() && section() === 'preview') {
          <section class="feature-panel">
            <h2>Pratinjau katalog kasir</h2>
            <form class="inline-search" (ngSubmit)="loadPreview()">
              <label>Cari produk<input name="previewSearch" [(ngModel)]="previewSearch" maxlength="100" placeholder="Nama, SKU, barcode"></label>
              <button type="submit" [disabled]="busy()">Tampilkan</button>
            </form>
            <div class="table-wrap"><table><thead><tr><th>SKU / Produk</th><th>Status</th><th>Harga reguler</th><th>Harga kasir</th><th>Display</th><th>Alternatif</th></tr></thead>
              <tbody>@for (product of preview(); track product.productId) {
                <tr><td>{{ product.sku }} · {{ product.name }}<small>{{ product.barcode || 'Tanpa barcode' }}</small></td>
                  <td>{{ product.status }}</td><td>{{ formatMoney(product.regularPrice) }}</td>
                  <td>{{ product.status === 'hold' || product.status === 'discontinued' ? 'Diblokir' : formatMoney(product.sellPrice) }}</td>
                  <td>{{ product.displayQuantity ?? 0 }}</td><td>{{ product.hasSubstitutes ? 'Tersedia' : '—' }}</td></tr>
              } @empty { <tr><td colspan="6">Tidak ada produk yang cocok.</td></tr> }</tbody>
            </table></div>
          </section>
        }
      </section>
    </app-admin-shell>
  `,
  styles: [`
    .merchandising-page { display: grid; gap: 18px; }
    .scope-row, .inline-search { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; }
    .scope-row label, .inline-search label { display: grid; gap: 5px; min-width: 220px; flex: 1; }
    .section-tabs { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
    .section-tabs button, button { border: 1px solid #dce1ec; border-radius: 7px; background: #fff; padding: 8px 12px; cursor: pointer; }
    .section-tabs button.selected { background: #5547c8; border-color: #5547c8; color: #fff; }
    .feature-panel { padding: 18px; border: 1px solid #e4e8f0; border-radius: 10px; background: #fff; }
    .feature-panel h2 { margin: 0 0 8px; }
    .hint { margin: 0 0 16px; color: #667085; font-size: 13px; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin: 14px 0; align-items: end; }
    label { display: grid; gap: 5px; font-size: 13px; }
    input, select, textarea { min-width: 0; padding: 9px; border: 1px solid #dce1ec; border-radius: 7px; font: inherit; }
    form button[type=submit], .feature-panel > button:not(.quiet-button) { background: #5547c8; border-color: #5547c8; color: #fff; }
    .wide-field { grid-column: span 2; }
    .quiet-button { background: #f7f8fb; }
    button:disabled { opacity: .6; cursor: wait; }
    .table-wrap { overflow-x: auto; margin: 14px 0; }
    table { width: 100%; border-collapse: collapse; min-width: 680px; }
    th, td { padding: 10px; border-bottom: 1px solid #edf0f5; text-align: left; vertical-align: top; font-size: 13px; }
    th { color: #626b7e; font-size: 11px; text-transform: uppercase; }
    td small { display: block; color: #7a8292; margin-top: 3px; }
    .active-row { background: #f6f5ff; }
    .status-tag { padding: 3px 8px; border-radius: 20px; background: #edf8f2; color: #236a42; }
    .status-hold, .status-discontinued { background: #fff0ef; color: #a33a32; }
    .status-clearance { background: #fff6df; color: #8c6000; }
    .actions { white-space: nowrap; }
    .actions button { margin-right: 5px; }
    .empty-state { color: #6b7280; padding: 12px; }
    .history-list { max-height: 220px; overflow: auto; padding-left: 20px; }
    .history-list li { padding: 4px 0; font-size: 13px; }
    .check-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin: 14px 0; }
    .check-grid label { display: flex; align-items: center; gap: 8px; }
    .check-grid input { min-width: auto; }
    .notes-field { max-width: 600px; margin-bottom: 12px; }
    @media (max-width: 700px) { .wide-field { grid-column: auto; } }
  `],
})
export class PosMerchandisingPage implements OnInit {
  private readonly api = inject(PosMerchandisingApiService);
  private readonly branchApi = inject(BranchApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly sections: { id: MerchandisingSection; label: string }[] = [
    { id: 'availability', label: 'Status jual' }, { id: 'quality', label: 'Quality hold' },
    { id: 'display', label: 'Display/demo' }, { id: 'markdown', label: 'Markdown' },
    { id: 'substitutes', label: 'Pengganti' }, { id: 'shelves', label: 'Layout rak' },
    { id: 'readiness', label: 'Kesiapan produk' }, { id: 'preview', label: 'Preview kasir' },
  ];
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly products = signal<{ id: string; sku: string; name: string; salePrice: number }[]>([]);
  protected readonly branchProducts = signal<MerchandisingProduct[]>([]);
  protected readonly holds = signal<QualityHold[]>([]);
  protected readonly displayStock = signal<DisplayStock[]>([]);
  protected readonly substitutes = signal<ProductSubstitute[]>([]);
  protected readonly layouts = signal<ShelfLayout[]>([]);
  protected readonly inspections = signal<ShelfInspection[]>([]);
  protected readonly preview = signal<CatalogPreviewProduct[]>([]);
  protected readonly statusHistory = signal<{
    id: string; previousStatus: string | null; newStatus: string; markdownPrice: number | null;
    reason: string; changedAt: string;
  }[]>([]);
  protected readonly selectedLayout = signal<ShelfLayout | null>(null);
  protected readonly section = signal<MerchandisingSection>('availability');
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly formatMoney = formatMoney;
  protected readonly readinessLabels = readinessChecklistLabels;

  protected branchId = '';
  protected productId = '';
  protected previewSearch = '';
  protected inspectionNotes = '';
  protected statusDraft: { status: BranchProductStatus; markdownPrice: number; reason: string } = {
    status: 'sellable', markdownPrice: 0, reason: '',
  };
  protected holdDraft: { itemCondition: QualityHold['itemCondition']; quantity: number; reason: string } = {
    itemCondition: 'damage', quantity: 1, reason: '',
  };
  protected displayDraft: { stockType: DisplayStockType; quantity: number; note: string } = {
    stockType: 'display', quantity: 0, note: '',
  };
  protected policyDraft: MarkdownPolicy = {
    branchId: '', maxMarkdownPercent: 30, minimumMarginPercent: 0, approvalThresholdPercent: 0, updatedAt: null,
  };
  protected substituteDraft = { substituteProductId: '', reason: '' };
  protected layoutDraft = { name: '', zone: '', shelf: '', position: '', facings: 1 };
  protected readiness = signal<Record<string, boolean>>(Object.fromEntries(
    Object.keys(readinessChecklistLabels).map((key) => [key, false]),
  ));
  protected inspectionDraft: { label: string; passed: boolean }[] = [
    { label: 'Label harga sesuai', passed: false },
    { label: 'Rak dan display bersih', passed: false },
    { label: 'Facing sesuai layout', passed: false },
    { label: 'Produk layak jual', passed: false },
  ];

  ngOnInit(): void {
    this.branchApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (branches) => {
        this.branches.set(branches.filter((branch) => branch.active));
        if (!this.branchId) this.branchId = this.branches()[0]?.id ?? '';
        this.loadProducts();
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Daftar cabang gagal dimuat.'),
    });
  }

  protected selectedProduct(): MerchandisingProduct | null {
    return this.branchProducts().find((item) => item.productId === this.productId) ?? null;
  }

  protected readinessEntries(): { key: string; label: string; done: boolean }[] {
    return Object.entries(this.readinessLabels).map(([key, label]) => ({
      key, label, done: this.readiness()[key] === true,
    }));
  }

  protected onBranchChanged(): void {
    this.loadProducts();
    this.load();
  }

  protected onProductChanged(): void {
    const product = this.selectedProduct();
    if (product) {
      this.statusDraft = {
        status: product.status, markdownPrice: Number(product.markdownPrice ?? 0), reason: '',
      };
      this.displayDraft = {
        stockType: this.displayDraft.stockType,
        quantity: Number(this.displayStock().find((item) =>
          item.productId === product.productId && item.stockType === this.displayDraft.stockType)?.quantity ?? 0),
        note: this.displayStock().find((item) =>
          item.productId === product.productId && item.stockType === this.displayDraft.stockType)?.note ?? '',
      };
      this.api.getReadiness(this.branchId, this.productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (data) => this.readiness.set(data.checklist),
        error: (error: unknown) => this.fail(error, 'Checklist kesiapan gagal dimuat.'),
      });
    } else {
      this.statusHistory.set([]);
    }
  }

  protected selectProductId(id: string): void {
    this.productId = id;
    this.onProductChanged();
  }

  protected load(): void {
    if (!this.branchId) return;
    this.loading.set(true);
    this.errorMessage.set('');
    let remaining = 7;
    const complete = (): void => {
      remaining -= 1;
      if (remaining === 0) this.loading.set(false);
    };
    this.api.listBranchProducts(this.branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => {
        this.branchProducts.set(rows);
        if (!rows.some((item) => item.productId === this.productId)) this.productId = rows[0]?.productId ?? '';
        this.onProductChanged();
        complete();
      },
      error: (error: unknown) => { this.fail(error, 'Status produk gagal dimuat.'); complete(); },
    });
    this.api.listQualityHolds(this.branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => { this.holds.set(rows); complete(); },
      error: (error: unknown) => { this.fail(error, 'Quality hold gagal dimuat.'); complete(); },
    });
    this.api.listDisplayStock(this.branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => { this.displayStock.set(rows); complete(); },
      error: (error: unknown) => { this.fail(error, 'Stok display gagal dimuat.'); complete(); },
    });
    this.api.getMarkdownPolicy(this.branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (policy) => { this.policyDraft = policy; complete(); },
      error: (error: unknown) => { this.fail(error, 'Kebijakan markdown gagal dimuat.'); complete(); },
    });
    this.api.listSubstitutes(this.branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => { this.substitutes.set(rows); complete(); },
      error: (error: unknown) => { this.fail(error, 'Daftar pengganti gagal dimuat.'); complete(); },
    });
    this.api.listShelfLayouts(this.branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => { this.layouts.set(rows); complete(); },
      error: (error: unknown) => { this.fail(error, 'Layout rak gagal dimuat.'); complete(); },
    });
    this.api.previewCatalog(this.branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => { this.preview.set(rows); complete(); },
      error: (error: unknown) => { this.fail(error, 'Pratinjau katalog gagal dimuat.'); complete(); },
    });
  }

  protected saveStatus(): void {
    const product = this.selectedProduct();
    if (!product) return;
    this.run(() => this.api.updateStatus(this.branchId, product.productId, {
      status: this.statusDraft.status,
      ...(this.statusDraft.status === 'clearance' ? { markdownPrice: this.statusDraft.markdownPrice } : {}),
      reason: this.statusDraft.reason,
    }), 'Status produk diperbarui dan dicatat.', () => {
      this.statusDraft.reason = '';
      this.statusHistory.set([]);
      this.load();
    });
  }

  protected loadHistory(product: MerchandisingProduct): void {
    this.api.listStatusHistory(this.branchId, product.productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.statusHistory.set(data),
      error: (error: unknown) => this.fail(error, 'Riwayat status gagal dimuat.'),
    });
  }

  protected createHold(): void {
    if (!this.productId) return;
    this.run(() => this.api.createQualityHold({
      branchId: this.branchId, productId: this.productId, ...this.holdDraft,
    }), 'Pengajuan quality hold dibuat.', () => {
      this.holdDraft = { itemCondition: 'damage', quantity: 1, reason: '' };
      this.load();
    });
  }

  protected decideHold(hold: QualityHold, status: 'approved' | 'rejected' | 'cleared'): void {
    const decisionNote = window.prompt('Catatan keputusan wajib:');
    if (!decisionNote?.trim()) return;
    this.run(() => this.api.decideQualityHold(hold.id, status, decisionNote.trim()),
      `Quality hold ${status === 'approved' ? 'disetujui' : status === 'rejected' ? 'ditolak' : 'dibersihkan'}.`, () => this.load());
  }

  protected saveDisplayStock(): void {
    if (!this.productId) return;
    this.run(() => this.api.setDisplayStock({
      branchId: this.branchId, productId: this.productId, ...this.displayDraft,
    }), 'Stok display diperbarui terpisah dari stok jual.', () => this.load());
  }

  protected onDisplayTypeChanged(stockType: DisplayStockType): void {
    const stock = this.displayStock().find((item) =>
      item.productId === this.productId && item.stockType === stockType);
    this.displayDraft.quantity = Number(stock?.quantity ?? 0);
    this.displayDraft.note = stock?.note ?? '';
  }

  protected savePolicy(): void {
    this.run(() => this.api.setMarkdownPolicy({
      branchId: this.branchId,
      maxMarkdownPercent: Number(this.policyDraft.maxMarkdownPercent),
      minimumMarginPercent: Number(this.policyDraft.minimumMarginPercent),
      approvalThresholdPercent: Number(this.policyDraft.approvalThresholdPercent),
    }), 'Kebijakan markdown cabang diperbarui.', () => this.load());
  }

  protected createSubstitute(): void {
    if (!this.productId) return;
    this.run(() => this.api.createSubstitute({
      branchId: this.branchId, productId: this.productId, ...this.substituteDraft,
    }), 'Produk pengganti disetujui untuk cabang.', () => {
      this.substituteDraft = { substituteProductId: '', reason: '' };
      this.load();
    });
  }

  protected deactivateSubstitute(item: ProductSubstitute): void {
    this.run(() => this.api.deactivateSubstitute(item.id), 'Pemetaan produk pengganti dinonaktifkan.', () => this.load());
  }

  protected createLayout(): void {
    if (!this.productId) return;
    const { name, zone, shelf, position, facings } = this.layoutDraft;
    this.run(() => this.api.createShelfLayout({
      branchId: this.branchId, name, zone,
      placements: [{ productId: this.productId, shelf, position, facings: Number(facings) }],
    }), 'Layout rak tersimpan.', () => {
      this.layoutDraft = { name: '', zone: '', shelf: '', position: '', facings: 1 };
      this.load();
    });
  }

  protected inspectLayout(layout: ShelfLayout): void {
    this.selectedLayout.set(layout);
    this.inspections.set([]);
    this.inspectionDraft = this.inspectionDraft.map((item) => ({ ...item, passed: false }));
    this.inspectionNotes = '';
  }

  protected toggleInspection(label: string, passed: boolean): void {
    this.inspectionDraft = this.inspectionDraft.map((item) => item.label === label ? { ...item, passed } : item);
  }

  protected saveInspection(): void {
    const layout = this.selectedLayout();
    if (!layout) return;
    this.run(() => this.api.createShelfInspection(layout.id, this.inspectionDraft, this.inspectionNotes),
      'Inspeksi rak dicatat.', () => {
        this.inspectionNotes = '';
        this.loadInspections(layout);
      });
  }

  protected loadInspections(layout: ShelfLayout): void {
    this.selectedLayout.set(layout);
    this.api.listShelfInspections(layout.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.inspections.set(data),
      error: (error: unknown) => this.fail(error, 'Riwayat inspeksi gagal dimuat.'),
    });
  }

  protected setReadinessEntry(key: string, done: boolean): void {
    this.readiness.update((current) => ({ ...current, [key]: done }));
  }

  protected saveReadiness(): void {
    this.run(() => this.api.setReadiness({
      branchId: this.branchId, productId: this.productId, checklist: this.readiness(),
    }), 'Checklist kesiapan produk disimpan.', () => this.load());
  }

  protected loadPreview(): void {
    this.api.previewCatalog(this.branchId, this.previewSearch).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.preview.set(rows),
      error: (error: unknown) => this.fail(error, 'Pratinjau katalog gagal dimuat.'),
    });
  }

  protected productName(productId: string): string {
    const product = this.products().find((item) => item.id === productId);
    return product ? `${product.sku} · ${product.name}` : productId;
  }

  protected statusClass(status: BranchProductStatus): string {
    return `status-${status}`;
  }

  protected completedCount(inspection: ShelfInspection): number {
    return inspection.checklist.filter((item) => item.passed).length;
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  private loadProducts(): void {
    if (!this.branchId) return;
    this.api.listProducts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.products.set(data),
      error: (error: unknown) => this.fail(error, 'Daftar produk gagal dimuat.'),
    });
  }

  private run<T>(operation: () => Observable<T>, success: string, after: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.errorMessage.set('');
    operation().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.successMessage.set(success);
        after();
      },
      error: (error: unknown) => this.fail(error, 'Operasi merchandising gagal.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.busy.set(false);
    this.loading.set(false);
    this.errorMessage.set(apiErrorMessage(error, fallback));
  }
}
