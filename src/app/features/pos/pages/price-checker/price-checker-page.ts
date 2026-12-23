import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { PosOperationsApiService } from '../../../../core/data-access/pos-operations-api.service';
import { InventoryScanResult, InventoryWarehouse } from '../../../admin/domain/models/inventory.models';
import { PosPriceQuote } from '../../../../shared/models/pos-operations.models';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

const IDLE_RESET_MS = 30_000;
interface PriceCheck { item: InventoryScanResult; quote: PosPriceQuote | null; }

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
  selector: 'app-price-checker-page',
  templateUrl: './price-checker-page.html',
  styleUrl: './price-checker-page.scss',
})
export class PriceCheckerPage implements OnInit {
  private readonly inventory = inject(InventoryApiService);
  private readonly posOperations = inject(PosOperationsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly codeInput = viewChild<ElementRef<HTMLInputElement>>('codeInput');
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly formatMoney = formatMoney;
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly warehouseId = signal('');
  protected readonly code = signal('');
  protected readonly result = signal<PriceCheck | null>(null);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');

  ngOnInit(): void {
    this.inventory.getPosWarehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => {
        const active = rows.filter((row) => row.active);
        this.warehouses.set(active);
        this.warehouseId.set((active.find((row) => row.isPosDefault) ?? active[0])?.id ?? '');
        this.focusInput();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Daftar gudang tidak dapat dimuat.')),
    });
    this.destroyRef.onDestroy(() => this.clearIdleTimer());
  }

  protected lookup(): void {
    const code = this.code().trim();
    if (!code) return;
    this.loading.set(true); this.errorMessage.set(''); this.result.set(null);
    const warehouseId = this.warehouseId() || undefined;
    this.inventory.lookupScanCode(code, warehouseId).pipe(
      // Only sellable products have a price; the quote applies branch and channel price rules like the cashier does.
      switchMap((item) => item.itemType !== 'product'
        ? of({ item, quote: null })
        : this.posOperations.quoteCurrentPrices({ productIds: [item.id], warehouseId, channel: 'in_store' }).pipe(
          map((quotes) => ({ item, quote: quotes.find((quote) => quote.productId === item.id && quote.minimumQuantity <= 1) ?? null })),
          catchError(() => of({ item, quote: null })),
        )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (check) => { this.loading.set(false); this.result.set(check); this.code.set(''); this.focusInput(); this.scheduleReset(); },
      error: (error: unknown) => {
        this.loading.set(false); this.code.set(''); this.focusInput(); this.scheduleReset();
        this.errorMessage.set(apiErrorMessage(error, `Produk dengan kode "${code}" tidak ditemukan.`));
      },
    });
  }

  protected setWarehouse(id: string): void { this.warehouseId.set(id); this.result.set(null); this.focusInput(); }

  protected basePrice(check: PriceCheck): number | null {
    return check.item.salePrice === undefined || check.item.salePrice === null ? null : Number(check.item.salePrice);
  }
  protected currentPrice(check: PriceCheck): number | null {
    return check.quote ? Number(check.quote.unitPrice) : this.basePrice(check);
  }
  protected hasSpecialPrice(check: PriceCheck): boolean {
    const base = this.basePrice(check); const current = this.currentPrice(check);
    return base !== null && current !== null && current < base;
  }
  protected stockHere(check: PriceCheck): number | null {
    const entry = check.item.availableByWarehouse.find((row) => row.warehouseId === this.warehouseId());
    return entry ? entry.available : null;
  }
  protected otherStock(check: PriceCheck): InventoryScanResult['availableByWarehouse'] {
    return check.item.availableByWarehouse.filter((row) => row.warehouseId !== this.warehouseId() && row.available > 0);
  }

  private scheduleReset(): void {
    this.clearIdleTimer();
    // A counter display should not keep showing the last customer's item.
    this.idleTimer = setTimeout(() => { this.result.set(null); this.errorMessage.set(''); }, IDLE_RESET_MS);
  }
  private clearIdleTimer(): void { if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = null; } }
  private focusInput(): void { queueMicrotask(() => this.codeInput()?.nativeElement.focus()); }
}
