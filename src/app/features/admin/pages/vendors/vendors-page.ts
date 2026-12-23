import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { importSpreadsheetRows } from '../../../../shared/utils/spreadsheet-import';
import { AuthService } from '../../../../core/auth/auth.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { VendorApiService } from '../../../../core/data-access/vendor-api.service';
import { RawMaterialApiService } from '../../../../core/data-access/raw-material-api.service';
import { SupplierContractApiService } from '../../../../core/data-access/supplier-contract-api.service';
import { VENDOR_REPOSITORY } from '../../application/vendor-repository.token';
import { Vendor } from '../../domain/models/vendor.models';
import { SupplierContract } from '../../domain/models/supplier-contract.models';
import { RawMaterial } from '../../domain/models/raw-material.models';
import { Product } from '../../../../shared/models/product.models';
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
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { normalizePhoneNumber } from '../../../../shared/utils/normalize-phone-number';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';
import { formatMoney } from '../../../../shared/utils/format-money';
import { emptyTaxIdentityDraft, formatTaxNumber, TaxIdentityDraft, taxIdentityDraftFrom, taxIdentityError, taxIdentityRequest } from '../../../../shared/utils/tax-identity';
import { TaxIdentityFields } from '../../../../shared/ui/tax-identity-fields/tax-identity-fields';
import { User } from '../../../../shared/models/identity.models';

interface VendorDraft {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  active: boolean;
  tax: TaxIdentityDraft;
}

interface ContractLineDraft {
  itemType: 'product' | 'raw-material';
  itemId: string;
  unitCost: number | null;
}

interface SupplierContractDraft {
  vendorId: string;
  contractNumber: string;
  title: string;
  startDate: string;
  endDate: string;
  paymentTermDays: number;
  notes: string;
}

const emptyContractLine = (): ContractLineDraft => ({
  itemType: 'raw-material',
  itemId: '',
  unitCost: null,
});

function localDate(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

const emptyDraft = (): VendorDraft => ({
  name: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
  active: true,
  tax: emptyTaxIdentityDraft(),
});

const vendorImportColumns: SpreadsheetImportColumn[] = [
  { key: 'name', label: 'Nama Vendor', required: true },
  { key: 'phone', label: 'Telepon' },
  { key: 'email', label: 'Email' },
  { key: 'address', label: 'Alamat' },
  { key: 'notes', label: 'Catatan' },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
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
    TaxIdentityFields,
  ],
  selector: 'app-vendors-page',
  styleUrl: './vendors-page.scss',
  templateUrl: './vendors-page.html',
})
export class VendorsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly vendorsRepository = inject(VENDOR_REPOSITORY);
  private readonly supplierContractsApi = inject(SupplierContractApiService);
  private readonly productsApi = inject(PosApiService);
  private readonly vendorApi = inject(VendorApiService);
  private readonly rawMaterialsApi = inject(RawMaterialApiService);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;
  protected readonly formatTaxNumber = formatTaxNumber;

  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly supplierAccounts = signal<User[]>([]);
  protected readonly portalSelections = signal<Record<string, string>>({});
  protected readonly linkingVendorId = signal('');
  protected readonly contractVendors = signal<Vendor[]>([]);
  protected readonly contracts = signal<SupplierContract[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly rawMaterials = signal<RawMaterial[]>([]);
  protected readonly contractDraft = signal<SupplierContractDraft>({
    vendorId: '',
    contractNumber: '',
    title: '',
    startDate: localDate(),
    endDate: localDate(),
    paymentTermDays: 30,
    notes: '',
  });
  protected readonly contractLines = signal<ContractLineDraft[]>([emptyContractLine()]);
  protected readonly draft = signal<VendorDraft>(emptyDraft());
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
  protected readonly savingContract = signal(false);
  protected readonly importColumns = vendorImportColumns;

  ngOnInit(): void {
    this.load();
    this.loadContracts();
    this.loadContractReferences();
    this.loadSupplierAccounts();
  }

  protected updatePortalSelection(vendorId: string, userId: string): void {
    this.portalSelections.update((current) => ({ ...current, [vendorId]: userId }));
  }

  protected linkSupplierAccount(vendor: Vendor): void {
    const userId = this.portalSelections()[vendor.id] ?? vendor.portalUserId ?? '';
    this.linkingVendorId.set(vendor.id);
    this.vendorApi.linkPortalAccount(vendor.id, userId || null).subscribe({
      next: () => {
        this.linkingVendorId.set('');
        this.successMessage.set(userId
          ? 'Akun portal supplier berhasil ditautkan.'
          : 'Tautan akun portal supplier berhasil dihapus.');
        this.load();
      },
      error: (error: unknown) => {
        this.linkingVendorId.set('');
        this.fail(error, 'Akun portal supplier gagal diperbarui.');
      },
    });
  }

  protected updateContract<K extends keyof SupplierContractDraft>(key: K, value: SupplierContractDraft[K]): void {
    this.contractDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateContractLine(index: number, patch: Partial<ContractLineDraft>): void {
    this.contractLines.update((lines) =>
      lines.map((line, current) => current === index
        ? { ...line, ...patch, ...(patch.itemType && patch.itemType !== line.itemType ? { itemId: '' } : {}) }
        : line),
    );
  }

  protected addContractLine(): void {
    this.contractLines.update((lines) => [...lines, emptyContractLine()]);
  }

  protected removeContractLine(index: number): void {
    this.contractLines.update((lines) => lines.filter((_line, current) => current !== index));
  }

  protected contractItems(type: ContractLineDraft['itemType']): Array<{ id: string; sku: string; name: string }> {
    return type === 'product' ? this.products() : this.rawMaterials();
  }

  protected createContract(): void {
    const form = this.contractDraft();
    const lines = this.contractLines();
    if (!form.vendorId || !form.contractNumber.trim() || !form.title.trim() ||
      !form.startDate || !form.endDate || form.startDate > form.endDate ||
      lines.length === 0 || lines.some((line) => !line.itemId || line.unitCost === null || line.unitCost < 0)) {
      this.errorMessage.set('Lengkapi supplier, nomor/judul kontrak, periode, serta harga setiap barang.');
      return;
    }

    this.savingContract.set(true);
    this.errorMessage.set('');
    this.supplierContractsApi.create({
      ...form,
      contractNumber: form.contractNumber.trim(),
      title: form.title.trim(),
      notes: form.notes.trim() || undefined,
      items: lines.map((line) => ({
        itemType: line.itemType,
        itemId: line.itemId,
        unitCost: line.unitCost!,
      })),
    }).subscribe({
      next: () => {
        this.savingContract.set(false);
        this.successMessage.set('Kontrak supplier disimpan sebagai draft; aktifkan setelah diperiksa.');
        this.contractDraft.update((draft) => ({
          ...draft,
          contractNumber: '',
          title: '',
          startDate: localDate(),
          endDate: localDate(),
          notes: '',
        }));
        this.contractLines.set([emptyContractLine()]);
        this.loadContracts();
      },
      error: (error: unknown) => {
        this.savingContract.set(false);
        this.fail(error, 'Kontrak supplier gagal disimpan.');
      },
    });
  }

  protected updateContractStatus(contract: SupplierContract, status: 'active' | 'cancelled'): void {
    this.supplierContractsApi.setStatus(contract.id, status).subscribe({
      next: () => {
        this.successMessage.set(status === 'active' ? 'Kontrak diaktifkan.' : 'Kontrak dibatalkan.');
        this.loadContracts();
      },
      error: (error: unknown) => this.fail(error, 'Status kontrak gagal diperbarui.'),
    });
  }

  private loadContracts(): void {
    this.supplierContractsApi.list().subscribe({
      next: (result) => this.contracts.set(result.data),
      error: (error: unknown) => this.fail(error, 'Daftar kontrak supplier gagal dimuat.'),
    });
  }

  private loadContractReferences(): void {
    forkJoin({
      vendors: this.vendorsRepository.getVendors({ page: 1, limit: 100, activeOnly: true }),
      products: this.productsApi.getProducts({ page: 1, limit: 100 }),
      rawMaterials: this.rawMaterialsApi.getRawMaterials({ page: 1, limit: 100, activeOnly: true }),
    }).subscribe({
      next: ({ vendors, products, rawMaterials }) => {
        this.contractVendors.set(vendors.data.filter((vendor) => vendor.active));
        this.products.set(products.data.filter((product) => product.active));
        this.rawMaterials.set(rawMaterials.data.filter((material) => material.active));
      },
      error: (error: unknown) => this.fail(error, 'Data katalog untuk kontrak supplier gagal dimuat.'),
    });
  }

  private loadSupplierAccounts(): void {
    this.productsApi.getUsers({ page: 1, limit: 100, role: 'supplier' }).subscribe({
      next: (result) => this.supplierAccounts.set(result.data.filter((user) => user.active)),
      error: (error: unknown) => this.fail(error, 'Akun supplier gagal dimuat.'),
    });
  }

  protected update<K extends keyof VendorDraft>(key: K, value: VendorDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected searchVendors(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.vendorsRepository
      .getVendors({
        page: this.page(),
        limit: this.pageSize,
        search: this.search(),
        sortBy: this.sortBy(),
        sortOrder: this.sortOrder(),
      })
      .subscribe({
        next: (result) => {
          this.vendors.set(result.data);
          this.total.set(result.pagination.total);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Daftar vendor gagal dimuat.'),
      });
  }

  protected setPage(page: number): void {
    const pageCount = Math.max(1, Math.ceil(this.total() / this.pageSize));
    if (page < 1 || page > pageCount || page === this.page()) return;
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
    const taxError = taxIdentityError(form.tax);
    if (taxError) {
      this.errorMessage.set(taxError);
      return;
    }
    const phone = form.phone.trim() ? normalizePhoneNumber(form.phone) : null;
    if (form.phone.trim() && !phone) {
      this.errorMessage.set(
        'Masukkan nomor telepon vendor yang valid, misalnya 0812... atau +62812....',
      );
      return;
    }

    const request = {
      name: form.name.trim(),
      phone,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
      active: form.active,
      ...taxIdentityRequest(form.tax),
    };
    const id = this.editingId();
    this.saving.set(true);
    this.errorMessage.set('');
    const operation = id
      ? this.vendorsRepository.updateVendor(id, request)
      : this.vendorsRepository.createVendor(request);
    operation.subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(
          id ? 'Vendor berhasil diperbarui.' : 'Vendor berhasil ditambahkan.',
        );
        this.reset();
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Vendor gagal disimpan.'),
    });
  }

  protected importVendors(rows: SpreadsheetRecord[]): void {
    this.importing.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, (row) => {
      const rawPhone = String(row['phone'] ?? '').trim();
      const phone = rawPhone ? normalizePhoneNumber(rawPhone) : null;
      if (rawPhone && !phone) throw new Error('Nomor telepon vendor tidak valid.');
      return this.vendorsRepository.createVendor({
        name: String(row['name'] ?? '').trim(),
        phone,
        email: optionalText(row['email']),
        address: optionalText(row['address']),
        notes: optionalText(row['notes']),
        active: true,
      });
    }).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.load();
        if (result.failed) {
          this.errorMessage.set(importSummary(result));
        } else {
          this.successMessage.set(`${result.created} vendor berhasil diimpor.`);
        }
      },
      error: (error: unknown) => {
        this.importing.set(false);
        this.fail(error, 'Impor vendor gagal.');
      },
    });
  }

  protected edit(vendor: Vendor): void {
    this.editingId.set(vendor.id);
    this.draft.set({
      name: vendor.name,
      phone: vendor.phone ?? '',
      email: vendor.email ?? '',
      address: vendor.address ?? '',
      notes: vendor.notes ?? '',
      active: vendor.active,
      tax: taxIdentityDraftFrom(vendor),
    });
  }

  protected reset(): void {
    this.editingId.set(null);
    this.draft.set(emptyDraft());
  }

  protected deactivate(vendor: Vendor): void {
    if (!window.confirm(`Nonaktifkan ${vendor.name}?`)) return;
    this.deactivatingId.set(vendor.id);
    this.vendorsRepository.deactivateVendor(vendor.id).subscribe({
      next: () => {
        this.deactivatingId.set(null);
        this.successMessage.set(`${vendor.name} berhasil dinonaktifkan.`);
        this.load();
      },
      error: (error: unknown) => {
        this.deactivatingId.set(null);
        this.fail(error, 'Vendor gagal dinonaktifkan.');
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

function importSummary(result: { created: number; failed: number; failures: string[] }): string {
  return `Impor vendor selesai: ${result.created} berhasil, ${result.failed} gagal. ${result.failures.slice(0, 3).join(' ')}`;
}
