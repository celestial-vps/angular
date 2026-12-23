import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import {
  BranchReplenishmentRecommendation, InventoryReplenishmentApiService, ReorderPlanResult,
} from '../../../../core/data-access/inventory-replenishment-api.service';
import { InventoryWarehouse } from '../../domain/models/inventory.models';
import { PurchaseOrder } from '../../domain/models/inventory-workflow.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

const PAGE_SIZE = 25;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, UiAdminShell, CurrencyPipe, DecimalPipe],
  selector: 'app-inventory-replenishment-page',
  templateUrl: './inventory-replenishment-page.html',
  styleUrl: './inventory-replenishment-page.scss',
})
export class InventoryReplenishmentPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly inventory = inject(InventoryApiService);
  private readonly api = inject(InventoryReplenishmentApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly warehouseId = signal('');
  protected readonly creating = signal(false);
  protected readonly result = signal<ReorderPlanResult | null>(null);

  protected readonly recommendations = signal<BranchReplenishmentRecommendation[]>([]);
  protected readonly minimumQuantity = signal(0);
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    this.inventory.getWarehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.warehouses.set(rows.filter((warehouse) => warehouse.active)),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Daftar gudang tidak dapat dimuat.')),
    });
    this.loadRecommendations();
  }

  protected loadRecommendations(page = 1): void {
    this.loading.set(true);
    this.api.getBranchRecommendations({ page, limit: PAGE_SIZE, minimumQuantity: Math.max(0, this.minimumQuantity() || 0) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (response) => { this.loading.set(false); this.recommendations.set(response.data); this.page.set(response.pagination.page); this.total.set(response.pagination.total); },
        error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, 'Rekomendasi replenishment tidak dapat dimuat.')); },
      });
  }
  protected lastPage(): number { return Math.max(1, Math.ceil(this.total() / PAGE_SIZE)); }
  protected goToPage(page: number): void { if (page >= 1 && page <= this.lastPage()) this.loadRecommendations(page); }

  protected createDrafts(): void {
    const warehouse = this.warehouses().find((item) => item.id === this.warehouseId());
    const scope = warehouse ? `gudang ${warehouse.code} - ${warehouse.name}` : 'semua gudang yang dapat Anda akses';
    if (!confirm(`Buat draf PO otomatis untuk ${scope}? Draf PO baru akan tersimpan dan perlu dibatalkan manual jika tidak sesuai.`)) return;
    this.creating.set(true); this.errorMessage.set(''); this.successMessage.set(''); this.result.set(null);
    this.api.createDraftPurchaseOrders(this.warehouseId() || undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.creating.set(false); this.result.set(response);
        this.successMessage.set(response.createdOrders.length ? `${response.createdOrders.length} draf PO dibuat.` : 'Tidak ada draf PO yang dibuat.');
      },
      error: (error: unknown) => { this.creating.set(false); this.errorMessage.set(apiErrorMessage(error, 'Draf PO tidak dapat dibuat.')); },
    });
  }
  protected reasonText(reason: ReorderPlanResult['reason']): string {
    if (reason === 'NO_REORDER_SETTINGS') return 'Belum ada aturan reorder per gudang. Atur titik dan jumlah reorder di menu Stok & Multi-Gudang.';
    if (reason === 'NO_ACCESSIBLE_WAREHOUSE') return 'Tidak ada gudang aktif yang dapat diakses.';
    return 'Semua item yang punya aturan reorder sudah cukup stoknya (termasuk PO yang sedang berjalan).';
  }
  protected orderTitle(order: PurchaseOrder): string {
    const warehouse = order.warehouse?.name ?? this.warehouses().find((item) => item.id === order.warehouseId)?.name ?? order.warehouseId;
    return `${order.vendor?.name ?? order.vendorId.slice(0, 8)} -> ${warehouse}`;
  }
  protected lineName(line: PurchaseOrder['items'][number]): string { return line.product?.name ?? line.rawMaterial?.name ?? line.productId ?? line.rawMaterialId ?? '-'; }
  protected lineTotal(order: PurchaseOrder): number { return order.items.reduce((sum, line) => sum + Number(line.orderedQuantity) * Number(line.unitCost), 0); }
  protected num(value: string | number): number { return Number(value); }
  protected setMinimum(value: number | string): void { this.minimumQuantity.set(Number(value) || 0); }

  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
}
