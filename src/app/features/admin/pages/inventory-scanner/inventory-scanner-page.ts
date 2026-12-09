import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { fromEvent, firstValueFrom } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { InventoryOfflineStoreService, OfflineStocktake } from '../../../../core/data-access/inventory-offline-store.service';
import { InventoryScanResult, InventoryWarehouse } from '../../domain/models/inventory.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

type CountLine = {
  itemType: 'product' | 'raw-material';
  itemId: string;
  name: string;
  sku: string;
  quantity: number;
  trackingMode: InventoryScanResult['trackingMode'];
  serialNumbers: string[];
  lotNumber: string;
  expiryDate: string;
};

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, FormsModule, UiAdminShell, UiButton, UiFormField],
  selector: 'app-inventory-scanner-page',
  styleUrl: './inventory-scanner-page.scss',
  templateUrl: './inventory-scanner-page.html',
})
export class InventoryScannerPage implements OnInit {
  private readonly api = inject(InventoryApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly offlineStore = inject(InventoryOfflineStoreService);
  private readonly router = inject(Router);

  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly selectedWarehouseId = signal('');
  protected readonly selectedLocationId = signal('');
  protected readonly code = signal('');
  protected readonly serialNumber = signal('');
  protected readonly lotNumber = signal('');
  protected readonly expiryDate = signal('');
  protected readonly scannedItem = signal<InventoryScanResult | null>(null);
  protected readonly countLines = signal<CountLine[]>([]);
  protected readonly pendingStocktakes = signal<OfflineStocktake[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly online = signal(typeof navigator === 'undefined' || navigator.onLine);
  protected readonly scanWasOffline = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  protected readonly locations = () => {
    const warehouse = this.warehouses().find((entry) => entry.id === this.selectedWarehouseId());
    return (warehouse?.locations ?? []).filter((location) =>
      location.active && ['storage', 'bin'].includes(location.locationType ?? 'storage'),
    );
  };

  ngOnInit(): void {
    if (typeof window !== 'undefined') {
      fromEvent(window, 'online').pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
        this.online.set(true);
        void this.syncPendingStocktakes();
      });
      fromEvent(window, 'offline').pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.online.set(false));
    }
    void this.loadPendingStocktakes().then(() => {
      if (this.online()) void this.syncPendingStocktakes();
    });
    this.api.getWarehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (warehouses) => {
        this.warehouses.set(warehouses);
        const selected = warehouses.find((warehouse) => warehouse.isPosDefault) ?? warehouses[0];
        this.selectedWarehouseId.set(selected?.id ?? '');
        this.selectedLocationId.set(
          selected?.locations.find((location) => location.active && location.locationType === 'storage')?.id ??
          selected?.locations.find((location) => location.active)?.id ?? '',
        );
      },
      error: (error: unknown) => this.fail(error, 'Daftar gudang gagal dimuat.'),
    });
  }

  protected setWarehouse(warehouseId: string): void {
    this.selectedWarehouseId.set(warehouseId);
    const warehouse = this.warehouses().find((entry) => entry.id === warehouseId);
    this.selectedLocationId.set(
      warehouse?.locations.find((location) => location.active && location.locationType === 'storage')?.id ??
      warehouse?.locations.find((location) => location.active)?.id ?? '',
    );
  }

  protected scan(): void {
    const code = this.code().trim();
    if (!code || !this.selectedWarehouseId()) return;
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.lookupScanCode(code, this.selectedWarehouseId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (item) => {
          this.scannedItem.set(item);
          this.scanWasOffline.set(false);
          this.loading.set(false);
          const userId = this.auth.user()?.id;
          if (userId) {
            void this.offlineStore.cacheScan(String(userId), this.selectedWarehouseId(), code, item).catch((error: unknown) =>
              this.fail(error, 'Barang ditemukan, tetapi cache scan offline gagal disimpan.'),
            );
          }
        },
        error: (error: unknown) => void this.useCachedScan(code, error),
      });
  }

  protected addCount(): void {
    const item = this.scannedItem();
    if (!item || !this.selectedLocationId()) return;
    const serial = this.serialNumber().trim();
    const lot = this.lotNumber().trim();
    if (item.trackingMode === 'serial_number' && !serial) {
      this.errorMessage.set('Masukkan nomor seri untuk barang yang dilacak per serial.');
      return;
    }
    if (item.trackingMode === 'batch_expiry' && (!lot || !this.expiryDate())) {
      this.errorMessage.set('Nomor lot dan tanggal kedaluwarsa wajib untuk barang batch.');
      return;
    }
    this.countLines.update((lines) => {
      const existing = lines.find((line) => line.itemType === item.itemType && line.itemId === item.id);
      if (existing) {
        if (existing.trackingMode !== item.trackingMode ||
            (item.trackingMode === 'batch_expiry' &&
             (existing.lotNumber !== lot || existing.expiryDate !== this.expiryDate()))) {
          this.errorMessage.set('Pisahkan barang dengan lot atau metode pelacakan yang berbeda.');
          return lines;
        }
        if (item.trackingMode === 'serial_number' && existing.serialNumbers.includes(serial)) {
          this.errorMessage.set('Nomor seri tersebut sudah dipindai.');
          return lines;
        }
        return lines.map((line) => line === existing
          ? {
              ...line,
              quantity: line.quantity + 1,
              serialNumbers: item.trackingMode === 'serial_number'
                ? [...line.serialNumbers, serial]
                : line.serialNumbers,
            }
          : line);
      }
      return [...lines, {
        itemType: item.itemType,
        itemId: item.id,
        name: item.name,
        sku: item.sku,
        quantity: 1,
        trackingMode: item.trackingMode,
        serialNumbers: item.trackingMode === 'serial_number' ? [serial] : [],
        lotNumber: item.trackingMode === 'batch_expiry' ? lot : '',
        expiryDate: item.trackingMode === 'batch_expiry' ? this.expiryDate() : '',
      }];
    });
    this.errorMessage.set('');
    this.scannedItem.set(null);
    this.scanWasOffline.set(false);
    this.code.set('');
    this.serialNumber.set('');
    this.lotNumber.set('');
    this.expiryDate.set('');
  }

  protected removeCount(itemId: string): void {
    this.countLines.update((lines) => lines.filter((line) => line.itemId !== itemId));
  }

  protected postStocktake(): void {
    if (!this.selectedLocationId() || !this.countLines().length) {
      this.errorMessage.set('Pilih lokasi dan pindai setidaknya satu barang.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    const userId = this.auth.user()?.id;
    if (!userId) {
      this.saving.set(false);
      this.errorMessage.set('Sesi pengguna tidak tersedia; masuk kembali sebelum menyimpan hasil hitung.');
      return;
    }
    const payload = {
      idempotencyKey: crypto.randomUUID(),
      locationId: this.selectedLocationId(),
      countDate: today(),
      notes: 'Stock opname menggunakan scanner barcode',
      lines: this.countLines().map((line) => ({
        itemType: line.itemType,
        itemId: line.itemId,
        countedQuantity: line.quantity,
        ...(line.serialNumbers.length ? { serialNumbers: line.serialNumbers } : {}),
        ...(line.lotNumber ? { lotNumber: line.lotNumber, expiryDate: line.expiryDate } : {}),
      })),
    };
    void this.offlineStore.enqueueStocktake(String(userId), payload).then(async () => {
      this.countLines.set([]);
      this.successMessage.set('Hasil hitung disimpan di antrean aman untuk sinkronisasi.');
      await this.loadPendingStocktakes();
      this.saving.set(false);
      if (this.online()) await this.syncPendingStocktakes();
    }).catch((error: unknown) => {
      this.saving.set(false);
      this.fail(error, 'Hasil hitung tidak dapat disimpan ke antrean offline.');
    });
  }

  protected syncStocktakes(): void {
    void this.syncPendingStocktakes();
  }

  private async loadPendingStocktakes(): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId) {
      this.pendingStocktakes.set([]);
      return;
    }
    try {
      this.pendingStocktakes.set(await this.offlineStore.listStocktakes(String(userId)));
    } catch (error) {
      this.fail(error, 'Antrean stock opname offline tidak dapat dibaca.');
    }
  }

  private async syncPendingStocktakes(): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId || !this.online() || this.saving()) return;
    this.saving.set(true);
    this.errorMessage.set('');
    try {
      const queued = await this.offlineStore.listStocktakes(String(userId));
      for (const record of queued) {
        try {
          await firstValueFrom(this.api.createStocktake(record.payload));
          await this.offlineStore.removeStocktake(record.id);
        } catch (error) {
          const message = apiErrorMessage(error, 'Sinkronisasi gagal; data tetap tersimpan dan aman untuk dicoba ulang.');
          await this.offlineStore.updateStocktakeError(record.id, message);
          this.errorMessage.set(message);
          break;
        }
      }
    } catch (error) {
      this.fail(error, 'Antrean stock opname tidak dapat disinkronkan.');
    } finally {
      this.saving.set(false);
      await this.loadPendingStocktakes();
    }
  }

  private async useCachedScan(code: string, error: unknown): Promise<void> {
    this.loading.set(false);
    if (error instanceof HttpErrorResponse && error.status !== 0) {
      this.fail(error, 'Barcode atau SKU tidak ditemukan.');
      return;
    }
    const userId = this.auth.user()?.id;
    if (!userId) {
      this.fail(error, 'Barcode atau SKU tidak ditemukan.');
      return;
    }
    try {
      const cached = await this.offlineStore.getCachedScan(String(userId), this.selectedWarehouseId(), code);
      if (!cached) {
        this.fail(error, 'Barcode atau SKU tidak ditemukan, dan belum tersedia di cache offline.');
        return;
      }
      this.scannedItem.set(cached);
      this.scanWasOffline.set(true);
      this.errorMessage.set('');
    } catch (cacheError) {
      this.fail(cacheError, 'Data scan offline tidak dapat dibaca.');
    }
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
  }
}
