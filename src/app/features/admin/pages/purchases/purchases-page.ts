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
import { PURCHASE_REPOSITORY } from '../../application/purchase-repository.token';
import { RAW_MATERIAL_REPOSITORY } from '../../application/raw-material-repository.token';
import { VENDOR_REPOSITORY } from '../../application/vendor-repository.token';
import {
  PurchaseItemRequest,
  Purchase,
} from '../../domain/models/purchase.models';
import { RawMaterial } from '../../domain/models/raw-material.models';
import { Vendor } from '../../domain/models/vendor.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiButtonDirective } from '../../../../shared/ui/button/ui-button.directive';
import { UiControl } from '../../../../shared/ui/control/ui-control';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { UiSearchField } from '../../../../shared/ui/search-field/ui-search-field';
import { UiSortHeader } from '../../../../shared/ui/sort-header/ui-sort-header';
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';
import { forkJoin, from, map, mergeMap, toArray } from 'rxjs';

interface PurchaseDraft {
  vendorId: string;
  purchaseDate: string;
  invoiceNumber: string;
  notes: string;
}

interface PurchaseLineDraft {
  rawMaterialId: string;
  quantity: number | null;
  unitCost: number | null;
  lotNumber: string;
  expiryDate: string;
  serials: string;
}

function localDate(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

const emptyLine = (): PurchaseLineDraft => ({
  rawMaterialId: '', quantity: null, unitCost: null, lotNumber: '', expiryDate: '', serials: '',
});

const purchaseImportColumns: SpreadsheetImportColumn[] = [
  { key: 'vendorName', label: 'Nama Vendor', required: true },
  { key: 'purchaseDate', label: 'Tanggal Pembelian', required: true, type: 'date' },
  { key: 'invoiceNumber', label: 'Nomor Invoice' },
  { key: 'notes', label: 'Catatan' },
  { key: 'materialSku', label: 'SKU Bahan Baku', required: true },
  { key: 'quantity', label: 'Jumlah', required: true, type: 'number' },
  { key: 'unitCost', label: 'Harga Modal per Unit', required: true, type: 'number' },
  { key: 'lotNumber', label: 'Nomor Batch' },
  { key: 'expiryDate', label: 'Tanggal Kedaluwarsa', type: 'date' },
  { key: 'serialNumbers', label: 'Nomor Seri' },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    UiAdminShell,
    UiButton,
    UiButtonDirective,
    UiControl,
    UiFormField,
    UiPagination,
    UiSearchField,
    UiSortHeader,
    UiSpinner,
    SpreadsheetImport,
  ],
  selector: 'app-purchases-page',
  styleUrl: './purchases-page.scss',
  templateUrl: './purchases-page.html',
})
export class PurchasesPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly purchasesRepository = inject(PURCHASE_REPOSITORY);
  private readonly vendorsRepository = inject(VENDOR_REPOSITORY);
  private readonly rawMaterialsRepository = inject(RAW_MATERIAL_REPOSITORY);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;

  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly materials = signal<RawMaterial[]>([]);
  protected readonly purchases = signal<Purchase[]>([]);
  protected readonly draft = signal<PurchaseDraft>({
    vendorId: '',
    purchaseDate: localDate(),
    invoiceNumber: '',
    notes: '',
  });
  protected readonly lines = signal<PurchaseLineDraft[]>([emptyLine()]);
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = 5;
  protected readonly total = signal(0);
  protected readonly sortBy = signal('purchaseDate');
  protected readonly sortOrder = signal<'asc' | 'desc'>('desc');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly importing = signal(false);
  protected readonly importColumns = purchaseImportColumns;
  ngOnInit(): void {
    this.loadPurchases();
    this.loadVendors();
    this.loadMaterials();
  }

  protected updateDraft<K extends keyof PurchaseDraft>(key: K, value: PurchaseDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateLine<K extends keyof PurchaseLineDraft>(
    index: number,
    key: K,
    value: PurchaseLineDraft[K],
  ): void {
    this.lines.update((lines) =>
      lines.map((line, current) => (current === index ? { ...line, [key]: value } : line)),
    );
  }

  protected addLine(): void {
    this.lines.update((lines) => [...lines, emptyLine()]);
  }

  protected removeLine(index: number): void {
    this.lines.update((lines) => lines.filter((_line, current) => current !== index));
  }

  protected searchPurchases(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.loadPurchases();
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    this.loadPurchases();
  }

  protected sort(field: string): void {
    this.sortOrder.set(this.sortBy() === field && this.sortOrder() === 'asc' ? 'desc' : 'asc');
    this.sortBy.set(field);
    this.page.set(1);
    this.loadPurchases();
  }

  protected pageCount(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  protected create(): void {
    const lines = this.lines();
    if (
      !this.draft().vendorId ||
      !lines.length ||
      lines.some(
        (line) =>
          !line.rawMaterialId ||
          line.quantity === null ||
          line.quantity <= 0 ||
          line.unitCost === null ||
          line.unitCost < 0,
      )
    ) {
      this.errorMessage.set(
        'Pilih vendor dan bahan baku, lalu isi jumlah serta harga modal tiap baris.',
      );
      return;
    }

    const form = this.draft();
    const items: PurchaseItemRequest[] = lines.map((line) => ({
      rawMaterialId: line.rawMaterialId,
      quantity: line.quantity!,
      unitCost: line.unitCost!,
      lotNumber: line.lotNumber.trim() || undefined,
      expiryDate: line.expiryDate || undefined,
      serialNumbers: line.serials.split(/[,\n]/).map((serial) => serial.trim()).filter(Boolean),
    }));
    this.saving.set(true);
    this.errorMessage.set('');
    this.purchasesRepository
      .createPurchase({
        vendorId: form.vendorId,
        purchaseDate: form.purchaseDate,
        invoiceNumber: form.invoiceNumber.trim() || undefined,
        notes: form.notes.trim() || undefined,
        items,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.successMessage.set('Pembelian berhasil dicatat dan stok bahan baku diperbarui.');
          this.draft.set({ vendorId: '', purchaseDate: localDate(), invoiceNumber: '', notes: '' });
          this.lines.set([emptyLine()]);
          this.page.set(1);
          this.loadPurchases();
          this.loadMaterials();
        },
        error: (error: unknown) => this.fail(error, 'Pembelian gagal dicatat.'),
      });
  }

  protected importPurchase(rows: SpreadsheetRecord[]): void {
    if (!rows.length) return;
    const header = rows[0];
    const headerKey = (row: SpreadsheetRecord): string => [
      'vendorName', 'purchaseDate', 'invoiceNumber', 'notes',
    ].map((key) => String(row[key] ?? '').trim().toLocaleLowerCase()).join('|');
    const expectedHeader = headerKey(header);
    if (rows.some((row) => headerKey(row) !== expectedHeader)) {
      this.errorMessage.set('Satu file impor hanya dapat berisi satu vendor, tanggal, invoice, dan catatan pembelian.');
      return;
    }

    this.importing.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    from(rows.entries()).pipe(
      mergeMap(([index, row]) => {
        const vendorName = String(row['vendorName'] ?? '').trim();
        const materialSku = String(row['materialSku'] ?? '').trim();
        const quantity = Number(row['quantity']);
        const unitCost = Number(row['unitCost']);
        if (!Number.isFinite(quantity) || quantity <= 0) {
          throw new Error(`Jumlah pada baris ${index + 2} harus lebih besar dari nol.`);
        }
        if (!Number.isFinite(unitCost) || unitCost < 0) {
          throw new Error(`Harga modal pada baris ${index + 2} tidak valid.`);
        }

        return forkJoin({
          vendors: this.vendorsRepository.getVendors({ page: 1, limit: 10, search: vendorName, activeOnly: true }),
          materials: this.rawMaterialsRepository.getRawMaterials({ page: 1, limit: 10, search: materialSku, activeOnly: true }),
        }).pipe(map(({ vendors, materials }) => {
          const vendor = vendors.data.find((item) =>
            item.active && item.name.toLocaleLowerCase() === vendorName.toLocaleLowerCase(),
          );
          if (!vendor) throw new Error(`Vendor "${vendorName}" tidak ditemukan atau tidak aktif (baris ${index + 2}).`);
          const material = materials.data.find((item) =>
            item.active && item.sku.toLocaleLowerCase() === materialSku.toLocaleLowerCase(),
          );
          if (!material) throw new Error(`SKU bahan baku "${materialSku}" tidak ditemukan atau tidak aktif (baris ${index + 2}).`);

          const lotNumber = String(row['lotNumber'] ?? '').trim();
          const expiryDate = String(row['expiryDate'] ?? '').trim();
          const serials = String(row['serialNumbers'] ?? '')
            .split(/[,\n;]+/)
            .map((serial) => serial.trim())
            .filter(Boolean);
          if (material.trackingMode === 'batch_expiry' && (!lotNumber || !expiryDate)) {
            throw new Error(`SKU ${materialSku} membutuhkan nomor batch dan tanggal kedaluwarsa (baris ${index + 2}).`);
          }
          if (material.trackingMode === 'serial_number' &&
            (!Number.isSafeInteger(quantity) || serials.length !== quantity || new Set(serials).size !== serials.length)) {
            throw new Error(`SKU ${materialSku} membutuhkan satu nomor seri unik per unit (baris ${index + 2}).`);
          }

          return {
            index,
            vendorId: vendor.id,
            line: {
              rawMaterialId: material.id,
              quantity,
              unitCost,
              lotNumber,
              expiryDate,
              serials: serials.join(', '),
            } satisfies PurchaseLineDraft,
          };
        }));
      }, 4),
      toArray(),
    ).subscribe({
      next: (resolved) => {
        resolved.sort((left, right) => left.index - right.index);
        const first = rows[0];
        this.draft.set({
          vendorId: resolved[0].vendorId,
          purchaseDate: String(first['purchaseDate']),
          invoiceNumber: String(first['invoiceNumber'] ?? '').trim(),
          notes: String(first['notes'] ?? '').trim(),
        });
        this.lines.set(resolved.map((item) => item.line));
        this.importing.set(false);
        this.successMessage.set(`${resolved.length} baris pembelian dimuat ke formulir. Tinjau kembali lalu simpan untuk memproses stok.`);
      },
      error: (error: unknown) => {
        this.importing.set(false);
        this.fail(error, 'Impor pembelian gagal divalidasi.');
      },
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

  protected trackingMode(materialId: string): string {
    return this.materials().find((material) => material.id === materialId)?.trackingMode ?? 'none';
  }

  private loadPurchases(): void {
    this.loading.set(true);
    this.purchasesRepository.getPurchases({
      page: this.page(),
      limit: this.pageSize,
      search: this.search(),
      sortBy: this.sortBy(),
      sortOrder: this.sortOrder(),
    }).subscribe({
      next: (result) => {
        this.purchases.set(result.data);
        this.total.set(result.pagination.total);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Daftar pembelian gagal dimuat.'),
    });
  }

  private loadVendors(): void {
    this.vendorsRepository.getVendors({ limit: 100 }).subscribe({
      next: (page) => this.vendors.set(page.data),
      error: (error: unknown) => this.fail(error, 'Daftar vendor gagal dimuat.'),
    });
  }

  private loadMaterials(): void {
    this.rawMaterialsRepository.getRawMaterials({ limit: 100 }).subscribe({
      next: (page) => this.materials.set(page.data),
      error: (error: unknown) => this.fail(error, 'Daftar bahan baku gagal dimuat.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }
}
