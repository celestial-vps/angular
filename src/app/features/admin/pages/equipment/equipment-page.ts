import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { AuthService } from '../../../../core/auth/auth.service';
import { EQUIPMENT_REPOSITORY } from '../../application/equipment-repository.token';
import { Equipment } from '../../domain/models/equipment.models';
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

interface EquipmentDraft extends Omit<Equipment, 'id' | 'purchaseCost'> {
  purchaseCost: number | null;
}

function localDate(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

const emptyDraft = (): EquipmentDraft => ({
  name: '',
  category: '',
  serialNumber: '',
  assetTag: '',
  manufacturer: '',
  model: '',
  purchaseDate: localDate(),
  purchaseCost: 0,
  warrantyUntil: null,
  lastMaintenanceDate: null,
  nextMaintenanceDate: null,
  location: '',
  status: 'active',
  notes: '',
  active: true,
});

const equipmentImportColumns: SpreadsheetImportColumn[] = [
  { key: 'name', label: 'Nama Peralatan', required: true },
  { key: 'category', label: 'Kategori', required: true },
  { key: 'purchaseDate', label: 'Tanggal Pembelian', required: true, type: 'date' },
  { key: 'purchaseCost', label: 'Nilai Perolehan', required: true, type: 'number' },
  { key: 'serialNumber', label: 'Nomor Seri' },
  { key: 'assetTag', label: 'Tag Aset' },
  { key: 'manufacturer', label: 'Pabrikan' },
  { key: 'model', label: 'Model' },
  { key: 'warrantyUntil', label: 'Garansi Sampai', type: 'date' },
  { key: 'location', label: 'Lokasi' },
  { key: 'notes', label: 'Catatan' },
  { key: 'status', label: 'Status' },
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
  selector: 'app-equipment-page',
  templateUrl: './equipment-page.html',
})
export class EquipmentPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly equipmentRepository = inject(EQUIPMENT_REPOSITORY);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;

  protected readonly equipment = signal<Equipment[]>([]);
  protected readonly draft = signal<EquipmentDraft>(emptyDraft());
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
  protected readonly importColumns = equipmentImportColumns;

  ngOnInit(): void {
    this.load();
  }

  protected update<K extends keyof EquipmentDraft>(key: K, value: EquipmentDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected searchEquipment(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.equipmentRepository
      .getEquipment({
        page: this.page(),
        limit: this.pageSize,
        search: this.search(),
        sortBy: this.sortBy(),
        sortOrder: this.sortOrder(),
      })
      .subscribe({
        next: (result) => {
          this.equipment.set(result.data);
          this.total.set(result.pagination.total);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Daftar peralatan gagal dimuat.'),
      });
  }

  protected pageCount(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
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
    const purchaseCost = form.purchaseCost;
    if (purchaseCost === null || purchaseCost < 0) {
      this.errorMessage.set('Harga perolehan harus berupa angka nol atau lebih.');
      return;
    }

    const request = {
      ...form,
      purchaseCost,
      name: form.name.trim(),
      category: form.category.trim(),
      serialNumber: form.serialNumber?.trim() || null,
      assetTag: form.assetTag?.trim() || null,
      manufacturer: form.manufacturer?.trim() || null,
      model: form.model?.trim() || null,
      warrantyUntil: form.warrantyUntil || null,
      lastMaintenanceDate: form.lastMaintenanceDate || null,
      nextMaintenanceDate: form.nextMaintenanceDate || null,
      location: form.location?.trim() || null,
      notes: form.notes?.trim() || null,
    };
    const id = this.editingId();
    this.saving.set(true);
    this.errorMessage.set('');
    const operation = id
      ? this.equipmentRepository.updateEquipment(id, request)
      : this.equipmentRepository.createEquipment(request);
    operation.subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(
          id ? 'Peralatan berhasil diperbarui.' : 'Peralatan berhasil ditambahkan.',
        );
        this.reset();
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Peralatan gagal disimpan.'),
    });
  }

  protected importEquipment(rows: SpreadsheetRecord[]): void {
    this.importing.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, (row) => {
      const cost = Number(row['purchaseCost']);
      if (!Number.isFinite(cost) || cost < 0) throw new Error('Nilai perolehan harus angka nol atau lebih.');
      const status = String(row['status'] ?? '').trim() || 'active';
      if (!isEquipmentStatus(status)) {
        throw new Error('Status harus active, maintenance, atau disposed.');
      }
      return this.equipmentRepository.createEquipment({
        name: String(row['name'] ?? '').trim(),
        category: String(row['category'] ?? '').trim(),
        serialNumber: optionalText(row['serialNumber']),
        assetTag: optionalText(row['assetTag']),
        manufacturer: optionalText(row['manufacturer']),
        model: optionalText(row['model']),
        purchaseDate: String(row['purchaseDate']),
        purchaseCost: cost,
        warrantyUntil: optionalText(row['warrantyUntil']),
        lastMaintenanceDate: null,
        nextMaintenanceDate: null,
        location: optionalText(row['location']),
        status,
        notes: optionalText(row['notes']),
        active: status !== 'disposed',
      });
    }).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.load();
        if (result.failed) {
          this.errorMessage.set(`Impor peralatan selesai: ${result.created} berhasil, ${result.failed} gagal. ${result.failures.slice(0, 3).join(' ')}`);
        } else {
          this.successMessage.set(`${result.created} peralatan berhasil diimpor.`);
        }
      },
      error: (error: unknown) => {
        this.importing.set(false);
        this.fail(error, 'Impor peralatan gagal.');
      },
    });
  }

  protected edit(item: Equipment): void {
    this.editingId.set(item.id);
    this.draft.set({
      name: item.name,
      category: item.category,
      serialNumber: item.serialNumber ?? '',
      assetTag: item.assetTag ?? '',
      manufacturer: item.manufacturer ?? '',
      model: item.model ?? '',
      purchaseDate: item.purchaseDate?.slice(0, 10) ?? '',
      purchaseCost: item.purchaseCost,
      warrantyUntil: item.warrantyUntil?.slice(0, 10) ?? null,
      lastMaintenanceDate: item.lastMaintenanceDate?.slice(0, 10) ?? null,
      nextMaintenanceDate: item.nextMaintenanceDate?.slice(0, 10) ?? null,
      location: item.location ?? '',
      status: item.status,
      notes: item.notes ?? '',
      active: item.active,
    });
  }

  protected reset(): void {
    this.editingId.set(null);
    this.draft.set(emptyDraft());
  }

  protected deactivate(item: Equipment): void {
    if (!window.confirm(`Nonaktifkan ${item.name}?`)) return;
    this.deactivatingId.set(item.id);
    this.equipmentRepository.deactivateEquipment(item.id).subscribe({
      next: () => {
        this.deactivatingId.set(null);
        this.successMessage.set(`${item.name} berhasil dinonaktifkan.`);
        this.load();
      },
      error: (error: unknown) => {
        this.deactivatingId.set(null);
        this.fail(error, 'Peralatan gagal dinonaktifkan.');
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

function isEquipmentStatus(value: string): value is Equipment['status'] {
  return ['active', 'maintenance', 'disposed'].includes(value);
}
