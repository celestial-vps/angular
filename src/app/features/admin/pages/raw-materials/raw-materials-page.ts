import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, of, switchMap } from 'rxjs';
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { AuthService } from '../../../../core/auth/auth.service';
import { RAW_MATERIAL_REPOSITORY } from '../../application/raw-material-repository.token';
import { RawMaterial, SupplierCostChangeRequest } from '../../domain/models/raw-material.models';
import { VENDOR_REPOSITORY } from '../../application/vendor-repository.token';
import { Vendor } from '../../domain/models/vendor.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiBadge } from '../../../../shared/ui/badge/ui-badge';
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
import { importSpreadsheetRows } from '../../../../shared/utils/spreadsheet-import';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';

interface MaterialDraft {
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  stock: number | null;
  reorderLevel: number | null;
  unitCost: number | null;
  storageLocation: string;
  preferredVendorId: string;
  preferredVendorSearch: string;
  costChangeReason: string;
  active: boolean;
}

const emptyDraft = (): MaterialDraft => ({
  sku: '',
  barcode: '',
  name: '',
  category: '',
  unit: 'pcs',
  stock: 0,
  reorderLevel: 0,
  unitCost: 0,
  storageLocation: '',
  preferredVendorId: '',
  preferredVendorSearch: '',
  costChangeReason: '',
  active: true,
});

const materialImportColumns: SpreadsheetImportColumn[] = [
  { key: 'sku', label: 'SKU', required: true },
  { key: 'name', label: 'Nama Bahan', required: true },
  { key: 'category', label: 'Kategori', required: true },
  { key: 'unit', label: 'Satuan', required: true },
  { key: 'stock', label: 'Stok Awal', required: true, type: 'number' },
  { key: 'reorderLevel', label: 'Batas Pemesanan', required: true, type: 'number' },
  { key: 'unitCost', label: 'Modal per Satuan', required: true, type: 'number' },
  { key: 'barcode', label: 'Barcode' },
  { key: 'storageLocation', label: 'Lokasi Penyimpanan' },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    UiAdminShell,
    UiBadge,
    UiButton,
    UiButtonDirective,
    UiControl,
    UiFormField,
    UiPagination,
    UiSearchField,
    UiSortHeader,
    SpreadsheetImport,
    UiSpinner,
  ],
  selector: 'app-raw-materials-page',
  templateUrl: './raw-materials-page.html',
})
export class RawMaterialsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly rawMaterialsRepository = inject(RAW_MATERIAL_REPOSITORY);
  private readonly vendorsRepository = inject(VENDOR_REPOSITORY);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;

  protected readonly materials = signal<RawMaterial[]>([]);
  protected readonly pendingCostChanges = signal<SupplierCostChangeRequest[]>([]);
  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly draft = signal<MaterialDraft>(emptyDraft());
  protected readonly editingId = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = 5;
  protected readonly total = signal(0);
  protected readonly sortBy = signal('name');
  protected readonly sortOrder = signal<'asc' | 'desc'>('asc');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly deactivatingId = signal<string | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly importing = signal(false);
  protected readonly importColumns = materialImportColumns;

  ngOnInit(): void {
    this.load();
    this.loadCostChanges();
    this.loadVendors('');
  }

  protected update<K extends keyof MaterialDraft>(key: K, value: MaterialDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected searchVendors(search: string): void {
    this.update('preferredVendorSearch', search);
    this.update('preferredVendorId', '');
    this.loadVendors(search);
  }

  protected setPreferredVendor(id: string): void {
    this.update('preferredVendorId', id);
  }

  protected searchMaterials(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.rawMaterialsRepository
      .getRawMaterials({
        page: this.page(),
        limit: this.pageSize,
        search: this.search(),
        sortBy: this.sortBy(),
        sortOrder: this.sortOrder(),
      })
      .subscribe({
        next: (result) => {
          this.materials.set(result.data);
          this.total.set(result.pagination.total);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Daftar bahan baku gagal dimuat.'),
      });
  }

  protected loadCostChanges(): void {
    this.rawMaterialsRepository.getSupplierCostChanges().subscribe({
      next: (requests) => this.pendingCostChanges.set(requests.filter((request) => request.status === 'pending')),
      error: (error: unknown) => this.fail(error, 'Pengajuan perubahan harga gagal dimuat.'),
    });
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    this.load();
  }

  protected sort(field: string): void {
    this.sortOrder.set(this.sortBy() === field && this.sortOrder() === 'asc' ? 'desc' : 'asc');
    this.sortBy.set(field);
    this.page.set(1);
    this.load();
  }

  protected save(): void {
    const form = this.draft();
    if (form.stock === null || form.reorderLevel === null || form.unitCost === null) {
      this.errorMessage.set('Stok, batas minimum, dan harga modal wajib berupa angka.');
      return;
    }

    const request = {
      sku: form.sku.trim(),
      barcode: form.barcode.trim() || null,
      name: form.name.trim(),
      category: form.category.trim(),
      unit: form.unit.trim(),
      stock: form.stock,
      reorderLevel: form.reorderLevel,
      unitCost: form.unitCost,
      storageLocation: form.storageLocation.trim() || null,
      preferredVendorId: form.preferredVendorId || null,
      active: form.active,
    };
    const id = this.editingId();
    const current = id ? this.materials().find((material) => material.id === id) : undefined;
    const costChangeNeedsApproval = !!current && this.isSignificantCostChange(current.unitCost, request.unitCost);
    if (costChangeNeedsApproval && (!request.preferredVendorId || !form.costChangeReason.trim())) {
      this.errorMessage.set('Perubahan modal 10% atau lebih memerlukan vendor utama dan alasan pengajuan.');
      return;
    }

    this.saving.set(true);
    this.errorMessage.set('');
    const updateRequest = id
      ? {
          sku: request.sku,
          name: request.name,
          category: request.category,
          unit: request.unit,
          reorderLevel: request.reorderLevel,
          ...(costChangeNeedsApproval ? {} : { unitCost: request.unitCost }),
          barcode: request.barcode,
          storageLocation: request.storageLocation,
          preferredVendorId: request.preferredVendorId,
          active: request.active,
        }
      : null;
    const operation: Observable<unknown> = id && updateRequest
      ? this.rawMaterialsRepository.updateRawMaterial(id, updateRequest).pipe(
          switchMap(() => costChangeNeedsApproval
            ? this.rawMaterialsRepository.requestSupplierCostChange(id, {
                proposedUnitCost: request.unitCost,
                reason: form.costChangeReason.trim(),
              })
            : of(null)),
        )
      : this.rawMaterialsRepository.createRawMaterial(request);
    operation.subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(
          costChangeNeedsApproval
            ? 'Perubahan harga diajukan dan menunggu persetujuan admin lain.'
            : id ? 'Bahan baku berhasil diperbarui.' : 'Bahan baku berhasil ditambahkan.',
        );
        this.reset();
        this.load();
        this.loadCostChanges();
      },
      error: (error: unknown) => this.fail(error, 'Bahan baku gagal disimpan.'),
    });
  }

  protected reviewCostChange(request: SupplierCostChangeRequest, decision: 'approved' | 'rejected'): void {
    this.rawMaterialsRepository.reviewSupplierCostChange(request.id, { decision }).subscribe({
      next: () => {
        this.successMessage.set(decision === 'approved' ? 'Perubahan harga disetujui.' : 'Perubahan harga ditolak.');
        this.load();
        this.loadCostChanges();
      },
      error: (error: unknown) => this.fail(error, 'Pengajuan perubahan harga gagal diproses.'),
    });
  }

  protected isSignificantCostChange(current: number, proposed: number): boolean {
    if (current === proposed) return false;
    if (current === 0) return proposed > 0;
    return Math.abs((proposed - current) / current) * 100 >= 10;
  }

  protected importMaterials(rows: SpreadsheetRecord[]): void {
    this.importing.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, (row) => {
      const stock = nonNegativeNumber(row['stock'], 'Stok awal');
      const reorderLevel = nonNegativeNumber(row['reorderLevel'], 'Batas pemesanan');
      const unitCost = nonNegativeNumber(row['unitCost'], 'Modal per satuan');
      return this.rawMaterialsRepository.createRawMaterial({
        sku: String(row['sku'] ?? '').trim(),
        name: String(row['name'] ?? '').trim(),
        category: String(row['category'] ?? '').trim(),
        unit: String(row['unit'] ?? '').trim(),
        stock,
        reorderLevel,
        unitCost,
        barcode: optionalText(row['barcode']),
        trackingMode: 'none',
        storageLocation: optionalText(row['storageLocation']),
        preferredVendorId: null,
        active: true,
      });
    }).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.load();
        if (result.failed) {
          this.errorMessage.set(`Impor bahan baku selesai: ${result.created} berhasil, ${result.failed} gagal. ${result.failures.slice(0, 3).join(' ')}`);
        } else {
          this.successMessage.set(`${result.created} bahan baku berhasil diimpor.`);
        }
      },
      error: (error: unknown) => {
        this.importing.set(false);
        this.fail(error, 'Impor bahan baku gagal.');
      },
    });
  }

  protected edit(material: RawMaterial): void {
    this.editingId.set(material.id);
    this.draft.set({
      sku: material.sku,
      barcode: material.barcode ?? '',
      name: material.name,
      category: material.category,
      unit: material.unit,
      stock: material.stock,
      reorderLevel: material.reorderLevel,
      unitCost: material.unitCost,
      storageLocation: material.storageLocation ?? '',
      preferredVendorId: material.preferredVendorId ?? '',
      preferredVendorSearch: material.preferredVendorName ?? '',
      costChangeReason: '',
      active: material.active,
    });
    this.loadVendors(material.preferredVendorName ?? '');
  }

  protected reset(): void {
    this.editingId.set(null);
    this.draft.set(emptyDraft());
  }

  protected deactivate(material: RawMaterial): void {
    if (!window.confirm(`Nonaktifkan ${material.name}?`)) return;
    this.deactivatingId.set(material.id);
    this.rawMaterialsRepository.deactivateRawMaterial(material.id).subscribe({
      next: () => {
        this.deactivatingId.set(null);
        this.successMessage.set(`${material.name} berhasil dinonaktifkan.`);
        this.load();
      },
      error: (error: unknown) => {
        this.deactivatingId.set(null);
        this.fail(error, 'Bahan baku gagal dinonaktifkan.');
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

  protected pageCount(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  private loadVendors(search: string): void {
    this.vendorsRepository.getVendors({ page: 1, limit: 5, search, activeOnly: true }).subscribe({
      next: (result) => this.vendors.set(result.data.filter((vendor) => vendor.active)),
      error: (error: unknown) => this.fail(error, 'Daftar vendor gagal dimuat.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }
}

function optionalText(value: unknown): string | null {
  const text = String(value ?? '').trim();
  return text || null;
}

function nonNegativeNumber(value: unknown, label: string): number {
  const result = Number(value);
  if (!Number.isFinite(result) || result < 0) throw new Error(`${label} harus angka nol atau lebih.`);
  return result;
}
