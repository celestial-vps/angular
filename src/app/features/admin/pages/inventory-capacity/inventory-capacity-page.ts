import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import {
  InventoryCapacityRow, InventoryCapacityUpdate, InventoryPlanningApiService,
} from '../../../../core/data-access/inventory-planning-api.service';
import { InventoryWarehouse } from '../../domain/models/inventory.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

const PAGE_SIZE = 50;
/** Same format the backend accepts: a non-negative quantity with up to three decimals. */
const QUANTITY_PATTERN = /^\d{1,11}(\.\d{1,3})?$/;

export type CapacityStatus = 'over' | 'alert' | 'normal' | 'unset';
export function capacityStatus(row: InventoryCapacityRow): CapacityStatus {
  if (row.capacityQuantity === null) return 'unset';
  if (row.overCapacity) return 'over';
  return row.alert ? 'alert' : 'normal';
}
const STATUS_LABELS: Record<CapacityStatus, string> = {
  over: 'Melebihi kapasitas',
  alert: 'Mendekati penuh',
  normal: 'Normal',
  unset: 'Kapasitas belum diatur',
};

interface CapacityDraft { key: string; capacity: string; threshold: number; }

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, FormsModule, UiAdminShell],
  selector: 'app-inventory-capacity-page',
  template: `
    <app-admin-shell title="Kapasitas Gudang & Bin" eyebrow="PERSEDIAAN & GUDANG"
      description="Pemakaian ruang setiap gudang dan bin dibanding kapasitasnya, beserta ambang peringatan."
      [errorMessage]="errorMessage()" [successMessage]="successMessage()"
      (logout)="logout()" (dismissError)="errorMessage.set('')" (dismissSuccess)="successMessage.set('')">
      <section class="admin-section" aria-label="Filter kapasitas">
        <div class="capacity-toolbar">
          <label class="capacity-field" for="capacityWarehouse">Gudang
            <select id="capacityWarehouse" name="capacityWarehouse" [ngModel]="warehouseId()" (ngModelChange)="selectWarehouse($event)">
              <option value="">Semua gudang</option>
              @for (warehouse of warehouses(); track warehouse.id) { <option [value]="warehouse.id">{{ warehouse.code }} · {{ warehouse.name }}</option> }
            </select>
          </label>
          <button class="table-edit-button" type="button" [disabled]="loading()" (click)="load()">Muat ulang</button>
        </div>
        <div class="capacity-cards">
          <div class="capacity-card over"><span>Melebihi kapasitas</span><strong>{{ counts().over }}</strong></div>
          <div class="capacity-card alert"><span>Mendekati penuh</span><strong>{{ counts().alert }}</strong></div>
          <div class="capacity-card"><span>Kapasitas belum diatur</span><strong>{{ counts().unset }}</strong></div>
        </div>
        <p class="capacity-note">Ringkasan di atas dihitung dari halaman yang sedang ditampilkan. Kosongkan kapasitas untuk menghapus batasnya.</p>
      </section>

      @if (loading()) { <div class="admin-empty">Memuat kapasitas...</div> }
      @else if (!rows().length) { <div class="admin-empty">Belum ada gudang atau bin aktif.</div> }
      @else {
        <section class="admin-section" aria-label="Daftar kapasitas">
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>JENIS</th><th>KODE / NAMA</th><th>TERPAKAI</th><th>KAPASITAS</th><th>UTILISASI</th><th>AMBANG</th><th>STATUS</th><th></th></tr></thead>
            <tbody>
              @for (row of rows(); track rowKey(row)) {
                <tr [class.capacity-row-over]="status(row) === 'over'">
                  <td>{{ row.scope === 'warehouse' ? 'Gudang' : 'Bin' }}</td>
                  <td><strong>{{ row.code }}</strong><small class="capacity-sub">{{ row.name }}</small></td>
                  <td>{{ row.usedQuantity | number: '1.0-3' }}</td>
                  @if (draft()?.key === rowKey(row)) {
                    <td><input class="capacity-input" type="text" inputmode="decimal" aria-label="Kapasitas" placeholder="Tanpa batas"
                      [ngModel]="draft()!.capacity" (ngModelChange)="updateDraft({ capacity: $event })" /></td>
                    <td>{{ row.utilizationPercent === null ? '-' : (row.utilizationPercent | number: '1.0-1') + '%' }}</td>
                    <td><input class="capacity-input capacity-threshold" type="number" min="1" max="100" aria-label="Ambang peringatan (%)"
                      [ngModel]="draft()!.threshold" (ngModelChange)="updateDraft({ threshold: $event })" /></td>
                    <td colspan="2" class="capacity-actions">
                      <button class="table-edit-button" type="button" [disabled]="saving()" (click)="save(row)">Simpan</button>
                      <button class="table-edit-button" type="button" [disabled]="saving()" (click)="draft.set(null)">Batal</button>
                    </td>
                  } @else {
                    <td>{{ row.capacityQuantity === null ? '-' : (row.capacityQuantity | number: '1.0-3') }}</td>
                    <td>
                      @if (row.utilizationPercent === null) { - }
                      @else {
                        <div class="capacity-bar" [attr.aria-label]="'Utilisasi ' + row.utilizationPercent + '%'">
                          <span [class]="'capacity-bar-fill ' + status(row)" [style.width.%]="barWidth(row)"></span>
                        </div>
                        {{ row.utilizationPercent | number: '1.0-1' }}%
                      }
                    </td>
                    <td>{{ row.alertThresholdPercent }}%</td>
                    <td><span [class]="'capacity-status ' + status(row)">{{ statusLabel(row) }}</span></td>
                    <td><button class="table-edit-button" type="button" (click)="edit(row)">Atur</button></td>
                  }
                </tr>
              }
            </tbody>
          </table></div>
          <div class="capacity-pager">
            <button class="table-edit-button" type="button" [disabled]="page() <= 1 || loading()" (click)="goTo(page() - 1)">Sebelumnya</button>
            <span>Halaman {{ page() }} dari {{ pageCount() }} · {{ total() }} lokasi</span>
            <button class="table-edit-button" type="button" [disabled]="page() >= pageCount() || loading()" (click)="goTo(page() + 1)">Berikutnya</button>
          </div>
        </section>
      }
    </app-admin-shell>
  `,
  styles: `
    .capacity-toolbar { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; }
    .capacity-field { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: #536079; }
    .capacity-field select { min-height: 40px; min-width: 240px; padding: 8px 10px; border: 1px solid #d7deea; border-radius: 8px; font: inherit; }
    .capacity-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-top: 14px; }
    .capacity-card { padding: 12px 14px; border: 1px solid #e3e8f2; border-radius: 12px; background: #fff; }
    .capacity-card span { display: block; font-size: 12px; color: #6b768c; }
    .capacity-card strong { font-size: 18px; }
    .capacity-card.over strong { color: #b42318; }
    .capacity-card.alert strong { color: #b54708; }
    .capacity-note, .capacity-sub { display: block; font-size: 12px; color: #6b768c; }
    .capacity-bar { display: inline-block; width: 90px; height: 8px; margin-right: 6px; border-radius: 4px; background: #eef1f6; overflow: hidden; vertical-align: middle; }
    .capacity-bar-fill { display: block; height: 100%; background: #12b76a; }
    .capacity-bar-fill.alert { background: #f79009; }
    .capacity-bar-fill.over { background: #d92d20; }
    .capacity-status { padding: 2px 8px; border-radius: 999px; font-size: 12px; background: #eef1f6; color: #344054; white-space: nowrap; }
    .capacity-status.over { background: #fee4e2; color: #b42318; }
    .capacity-status.alert { background: #fef0c7; color: #b54708; }
    .capacity-status.normal { background: #d1fadf; color: #027a48; }
    .capacity-row-over td { background: #fffbfa; }
    .capacity-input { width: 120px; min-height: 34px; padding: 6px 8px; border: 1px solid #d7deea; border-radius: 6px; font: inherit; }
    .capacity-threshold { width: 72px; }
    .capacity-actions { display: flex; gap: 6px; }
    .capacity-pager { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; font-size: 13px; color: #536079; }
  `,
})
export class InventoryCapacityPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly inventory = inject(InventoryApiService);
  private readonly planning = inject(InventoryPlanningApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly warehouseId = signal('');
  protected readonly rows = signal<InventoryCapacityRow[]>([]);
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly draft = signal<CapacityDraft | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));
  protected readonly counts = computed(() => {
    const counts = { over: 0, alert: 0, unset: 0 };
    for (const row of this.rows()) {
      const status = capacityStatus(row);
      if (status !== 'normal') counts[status] += 1;
    }
    return counts;
  });

  ngOnInit(): void {
    this.inventory.getWarehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (warehouses) => this.warehouses.set(warehouses.filter((warehouse) => warehouse.active)),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Daftar gudang tidak dapat dimuat.')),
    });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.draft.set(null);
    this.planning.getCapacityReport({ page: this.page(), limit: PAGE_SIZE, warehouseId: this.warehouseId() || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (result) => {
          this.rows.set(result.data);
          this.total.set(result.pagination.total);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Laporan kapasitas tidak dapat dimuat.'));
        },
      });
  }

  protected selectWarehouse(warehouseId: string): void {
    this.warehouseId.set(warehouseId);
    this.page.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected edit(row: InventoryCapacityRow): void {
    this.draft.set({ key: this.rowKey(row), capacity: row.capacityQuantity === null ? '' : String(row.capacityQuantity), threshold: row.alertThresholdPercent });
  }

  protected updateDraft(change: Partial<Omit<CapacityDraft, 'key'>>): void {
    this.draft.update((draft) => (draft ? { ...draft, ...change } : draft));
  }

  protected save(row: InventoryCapacityRow): void {
    const draft = this.draft();
    if (!draft) return;
    const capacity = String(draft.capacity ?? '').trim().replace(',', '.');
    if (capacity && !QUANTITY_PATTERN.test(capacity)) {
      this.errorMessage.set('Kapasitas harus berupa angka positif dengan paling banyak 3 angka desimal.');
      return;
    }
    const threshold = Number(draft.threshold);
    if (!Number.isFinite(threshold) || threshold < 1 || threshold > 100) {
      this.errorMessage.set('Ambang peringatan harus antara 1 dan 100 persen.');
      return;
    }
    const input: InventoryCapacityUpdate = { capacityQuantity: capacity || null, capacityAlertThreshold: threshold };
    this.saving.set(true);
    this.planning.updateCapacity(row.scope, row.resourceId, input).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(`Kapasitas ${row.scope === 'warehouse' ? 'gudang' : 'bin'} ${row.code} disimpan.`);
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Kapasitas tidak dapat disimpan.'));
      },
    });
  }

  protected rowKey(row: InventoryCapacityRow): string { return `${row.scope}:${row.resourceId}`; }
  protected status(row: InventoryCapacityRow): CapacityStatus { return capacityStatus(row); }
  protected statusLabel(row: InventoryCapacityRow): string { return STATUS_LABELS[capacityStatus(row)]; }
  protected barWidth(row: InventoryCapacityRow): number { return Math.min(100, Math.max(0, row.utilizationPercent ?? 0)); }
  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
}
