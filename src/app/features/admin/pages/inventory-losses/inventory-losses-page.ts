import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { INVENTORY_LOSS_REPOSITORY } from '../../application/inventory-loss-repository.token';
import { RAW_MATERIAL_REPOSITORY } from '../../application/raw-material-repository.token';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { Product } from '../../../../shared/models/product.models';
import { InventoryLoss, InventoryLossRequest } from '../../domain/models/inventory-loss.models';
import { RawMaterial } from '../../domain/models/raw-material.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { UiSearchField } from '../../../../shared/ui/search-field/ui-search-field';
import { UiSortHeader } from '../../../../shared/ui/sort-header/ui-sort-header';
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

interface LossDraft {
  itemId: string;
  quantity: number | null;
  reason: InventoryLossRequest['reason'];
  occurredAt: string;
  notes: string;
}

function localDate(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function emptyDraft(): LossDraft {
  return { itemId: '', quantity: null, reason: 'expired', occurredAt: localDate(), notes: '' };
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    UiAdminShell,
    UiButton,
    UiFormField,
    UiPagination,
    UiSearchField,
    UiSortHeader,
    UiSpinner,
  ],
  selector: 'app-inventory-losses-page',
  templateUrl: './inventory-losses-page.html',
})
export class InventoryLossesPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly inventoryLossRepository = inject(INVENTORY_LOSS_REPOSITORY);
  private readonly rawMaterialsRepository = inject(RAW_MATERIAL_REPOSITORY);
  private readonly pos = inject(POS_REPOSITORY);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;

  protected readonly losses = signal<InventoryLoss[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly materials = signal<RawMaterial[]>([]);
  protected readonly inventoryType = signal<InventoryLossRequest['inventoryType']>('product');
  protected readonly draft = signal<LossDraft>(emptyDraft());
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = 5;
  protected readonly total = signal(0);
  protected readonly sortBy = signal('occurredAt');
  protected readonly sortOrder = signal<'asc' | 'desc'>('desc');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  ngOnInit(): void {
    this.loadLosses();
    this.loadProducts();
    this.loadMaterials();
  }

  protected update<K extends keyof LossDraft>(key: K, value: LossDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected changeInventoryType(value: InventoryLossRequest['inventoryType']): void {
    this.inventoryType.set(value);
    this.update('itemId', '');
  }

  protected quantityStep(): string {
    return this.inventoryType() === 'product' ? '1' : '0.001';
  }

  protected searchLosses(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.loadLosses();
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    this.loadLosses();
  }

  protected sort(field: string): void {
    this.sortOrder.set(this.sortBy() === field && this.sortOrder() === 'asc' ? 'desc' : 'asc');
    this.sortBy.set(field);
    this.page.set(1);
    this.loadLosses();
  }

  protected pageCount(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  protected createLoss(): void {
    const form = this.draft();
    if (!form.itemId || form.quantity === null || form.quantity <= 0) {
      this.errorMessage.set('Pilih barang dan masukkan jumlah yang valid.');
      return;
    }
    if (
      this.inventoryType() === 'product'
        ? !Number.isSafeInteger(form.quantity)
        : Math.round(form.quantity * 1000) / 1000 !== form.quantity
    ) {
      this.errorMessage.set(
        this.inventoryType() === 'product'
          ? 'Jumlah produk harus berupa bilangan bulat.'
          : 'Jumlah bahan baku maksimal memiliki tiga angka desimal.',
      );
      return;
    }

    const request: InventoryLossRequest = {
      inventoryType: this.inventoryType(),
      ...(this.inventoryType() === 'product'
        ? { productId: form.itemId }
        : { rawMaterialId: form.itemId }),
      quantity: form.quantity,
      reason: form.reason,
      occurredAt: form.occurredAt,
      notes: form.notes.trim() || undefined,
    };
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.inventoryLossRepository.createInventoryLoss(request).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Permintaan write-off dikirim dan menunggu persetujuan admin lain.');
        this.draft.set(emptyDraft());
        this.page.set(1);
        this.loadLosses();
        this.loadProducts();
        this.loadMaterials();
      },
      error: (error: unknown) => this.fail(error, 'Kehilangan stok gagal dicatat.'),
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected dismissError(): void {
    this.errorMessage.set('');
  }

  protected dismissSuccess(): void {
    this.successMessage.set('');
  }

  private loadLosses(): void {
    this.loading.set(true);
    this.inventoryLossRepository.getInventoryLosses({
      page: this.page(),
      limit: this.pageSize,
      search: this.search(),
      sortBy: this.sortBy(),
      sortOrder: this.sortOrder(),
    }).subscribe({
      next: (result) => {
        this.losses.set(result.data);
        this.total.set(result.pagination.total);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Riwayat barang rusak/kedaluwarsa gagal dimuat.'),
    });
  }

  private loadProducts(): void {
    this.pos.getProducts().subscribe({
      next: (response) => this.products.set(response.data.filter((product) => product.active)),
      error: (error: unknown) => this.fail(error, 'Daftar produk gagal dimuat.'),
    });
  }

  private loadMaterials(): void {
    this.rawMaterialsRepository.getRawMaterials({ limit: 100 }).subscribe({
      next: (response) => this.materials.set(response.data.filter((material) => material.active)),
      error: (error: unknown) => this.fail(error, 'Daftar bahan baku gagal dimuat.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }
}
