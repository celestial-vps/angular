import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { switchMap, throwError } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { SavedViewsBar } from '../../../../shared/ui/saved-views/saved-views-bar';
import { TaxIdentityFields } from '../../../../shared/ui/tax-identity-fields/tax-identity-fields';
import { emptyTaxIdentityDraft, TaxIdentityDraft, taxIdentityDraftFrom, taxIdentityError, taxIdentityRequest } from '../../../../shared/utils/tax-identity';
import { buildCustomerViewConfiguration, parseCustomerViewConfiguration } from './customer-saved-view';
import { CUSTOMER_REPOSITORY } from '../../application/customer-repository.token';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { User } from '../../../../shared/models/identity.models';
import { Customer } from '../../domain/models/customer.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiBadge } from '../../../../shared/ui/badge/ui-badge';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiControl } from '../../../../shared/ui/control/ui-control';
import { UiButtonDirective } from '../../../../shared/ui/button/ui-button.directive';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { UiSearchField } from '../../../../shared/ui/search-field/ui-search-field';
import { UiSortHeader } from '../../../../shared/ui/sort-header/ui-sort-header';
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { normalizePhoneNumber } from '../../../../shared/utils/normalize-phone-number';
import { importSpreadsheetRows } from '../../../../shared/utils/spreadsheet-import';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';

interface CustomerDraft {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  customerCode: string;
  customerType: '' | 'individual' | 'business';
  companyName: string;
  creditLimit: string;
  creditTermDays: number;
  latitude: number | null;
  longitude: number | null;
  salesmanSearch: string;
  salesmanId: string;
  active: boolean;
  /** null when the record was loaded without tax data; the fields are then neither shown nor sent. */
  tax: TaxIdentityDraft | null;
}

const emptyDraft = (): CustomerDraft => ({
  name: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
  customerCode: '',
  customerType: '',
  companyName: '',
  creditLimit: '',
  creditTermDays: 30,
  latitude: null,
  longitude: null,
  salesmanSearch: '',
  salesmanId: '',
  active: true,
  tax: emptyTaxIdentityDraft(),
});

const customerImportColumns: SpreadsheetImportColumn[] = [
  { key: 'name', label: 'Nama', required: true },
  { key: 'phone', label: 'Telepon', required: true },
  { key: 'email', label: 'Email' },
  { key: 'customerCode', label: 'Kode Customer' },
  { key: 'customerType', label: 'Tipe Customer' },
  { key: 'companyName', label: 'Nama Perusahaan' },
  { key: 'address', label: 'Alamat' },
  { key: 'notes', label: 'Catatan' },
  { key: 'salesmanEmail', label: 'Email Salesman', required: true },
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
    SavedViewsBar,
    TaxIdentityFields,
  ],
  selector: 'app-customers-page',
  templateUrl: './customers-page.html',
})
export class CustomersPage implements OnDestroy, OnInit {
  protected readonly auth = inject(AuthService);
  private readonly customersRepository = inject(CUSTOMER_REPOSITORY);
  private readonly pos = inject(POS_REPOSITORY);
  private readonly router = inject(Router);

  protected readonly customers = signal<Customer[]>([]);
  protected readonly salesmen = signal<User[]>([]);
  protected readonly salesmanSearch = signal('');
  protected readonly draft = signal<CustomerDraft>(emptyDraft());
  protected readonly customerImagePreview = signal<string | null>(null);
  protected readonly selectedImage = signal<File | null>(null);
  protected readonly currentImageUrl = signal<string | null>(null);
  protected readonly editingId = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = 5;
  protected readonly total = signal(0);
  protected readonly sortBy = signal('name');
  protected readonly sortOrder = signal<'asc' | 'desc'>('asc');
  protected readonly savedConfiguration = computed<SavedViewConfiguration>(() => buildCustomerViewConfiguration({
    search: this.search(), sortBy: this.sortBy(), sortOrder: this.sortOrder(),
  }));
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly deactivatingId = signal<string | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly importing = signal(false);
  protected readonly importColumns = customerImportColumns;
  private readonly selectedImageObjectUrl = signal<string | null>(null);

  ngOnInit(): void {
    this.loadSalesmen();
    this.loadCustomers();
  }

  ngOnDestroy(): void {
    this.revokeSelectedImageObjectUrl();
  }

  protected update<K extends keyof CustomerDraft>(key: K, value: CustomerDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected searchSalesmen(search: string): void {
    this.salesmanSearch.set(search);
    this.loadSalesmen(search);
  }

  protected searchCustomers(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.loadCustomers();
  }

  protected applySavedView(configuration: SavedViewConfiguration): void {
    const filters = parseCustomerViewConfiguration(configuration);
    this.search.set(filters.search); this.sortBy.set(filters.sortBy); this.sortOrder.set(filters.sortOrder);
    this.page.set(1);
    this.loadCustomers();
  }
  protected loadCustomers(): void {
    this.loading.set(true);
    this.customersRepository
      .getCustomers({
        page: this.page(),
        limit: this.pageSize,
        search: this.search(),
        sortBy: this.sortBy(),
        sortOrder: this.sortOrder(),
      })
      .subscribe({
        next: (result) => {
          this.customers.set(result.data);
          this.total.set(result.pagination.total);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Daftar customer gagal dimuat.'),
      });
  }

  protected setPage(page: number): void {
    const pageCount = Math.max(1, Math.ceil(this.total() / this.pageSize));
    if (page < 1 || page > pageCount || page === this.page()) return;
    this.page.set(page);
    this.loadCustomers();
  }

  protected sort(field: string): void {
    this.sortOrder.set(this.sortBy() === field && this.sortOrder() === 'asc' ? 'desc' : 'asc');
    this.sortBy.set(field);
    this.page.set(1);
    this.loadCustomers();
  }

  protected save(): void {
    const form = this.draft();
    const taxError = form.tax ? taxIdentityError(form.tax) : null;
    if (taxError) {
      this.errorMessage.set(taxError);
      return;
    }
    const phone = normalizePhoneNumber(form.phone);
    if (!phone) {
      this.errorMessage.set(
        'Masukkan nomor telepon customer yang valid, misalnya 0812... atau +62812....',
      );
      return;
    }

    const request = {
      name: form.name.trim(),
      phone,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
      customerCode: form.customerCode.trim() || null,
      customerType: form.customerType || null,
      companyName: form.companyName.trim() || null,
      creditLimit: form.creditLimit.trim() ? form.creditLimit.trim() : null,
      creditTermDays: form.creditTermDays,
      latitude: form.latitude,
      longitude: form.longitude,
      salesmanId: form.salesmanId,
      active: form.active,
      ...(form.tax ? taxIdentityRequest(form.tax) : {}),
    };
    const id = this.editingId();
    this.saving.set(true);
    this.errorMessage.set('');
    const operation = id
      ? this.customersRepository.updateCustomer(id, request)
      : this.customersRepository.createCustomer(request);

    operation.subscribe({
      next: (customer) => {
        const image = this.selectedImage();
        if (image) {
          this.editingId.set(customer.id);
          this.customersRepository.uploadCustomerImage(customer.id, image).subscribe({
            next: () => this.customerSaved(Boolean(id)),
            error: (error: unknown) => {
              this.saving.set(false);
              this.successMessage.set('Data customer tersimpan, tetapi gambar gagal diunggah.');
              this.fail(error, 'Silakan coba unggah gambar kembali.');
            },
          });
          return;
        }

        this.customerSaved(Boolean(id));
      },
      error: (error: unknown) => this.fail(error, 'Customer gagal disimpan.'),
    });
  }

  protected importCustomers(rows: SpreadsheetRecord[]): void {
    this.importing.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, (row) => {
      const email = String(row['salesmanEmail'] ?? '').trim().toLocaleLowerCase();
      const rawCustomerType = String(row['customerType'] ?? '').trim();
      if (rawCustomerType && rawCustomerType !== 'individual' && rawCustomerType !== 'business') {
        throw new Error('Tipe customer harus individual atau business.');
      }
      const customerType: Customer['customerType'] =
        rawCustomerType === 'individual' || rawCustomerType === 'business' ? rawCustomerType : null;
      const phone = normalizePhoneNumber(String(row['phone'] ?? ''));
      if (!phone) throw new Error('Nomor telepon customer tidak valid.');
      return this.pos.getSalesmen({ limit: 5, search: email }).pipe(
        switchMap((result) => {
          const salesman = result.data.find((user) =>
            user.active && user.email.toLocaleLowerCase() === email,
          );
          if (!salesman) return throwError(() => new Error(`Salesman ${email} tidak ditemukan atau tidak aktif.`));
          return this.customersRepository.createCustomer({
            name: String(row['name'] ?? '').trim(),
            phone,
            email: optionalText(row['email']),
            address: optionalText(row['address']),
            notes: optionalText(row['notes']),
            customerCode: optionalText(row['customerCode']),
            customerType,
            companyName: optionalText(row['companyName']),
            latitude: null,
            longitude: null,
            salesmanId: String(salesman.id),
            active: true,
          });
        }),
      );
    }).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.loadCustomers();
        if (result.failed) {
          this.errorMessage.set(importSummary('customer', result));
        } else {
          this.successMessage.set(`${result.created} customer berhasil diimpor.`);
        }
      },
      error: (error: unknown) => {
        this.importing.set(false);
        this.fail(error, 'Impor customer gagal.');
      },
    });
  }

  protected edit(customer: Customer): void {
    this.clearSelectedImage();
    this.editingId.set(customer.id);
    this.currentImageUrl.set(customer.imageUrl ?? null);
    this.customerImagePreview.set(customer.imageUrl ?? null);
    this.draft.set({
      name: customer.name,
      phone: customer.phone,
      email: customer.email ?? '',
      address: customer.address ?? '',
      notes: customer.notes ?? '',
      customerCode: customer.customerCode ?? '',
      customerType: customer.customerType ?? '',
      companyName: customer.companyName ?? '',
      creditLimit: customer.creditLimit == null ? '' : String(customer.creditLimit),
      creditTermDays: customer.creditTermDays ?? 30,
      latitude: customer.latitude ?? null,
      longitude: customer.longitude ?? null,
      salesmanSearch: customer.salesmanName ?? '',
      salesmanId: customer.salesmanId,
      active: customer.active,
      tax: customer.taxIdentity ? taxIdentityDraftFrom(customer.taxIdentity) : null,
    });
    this.searchSalesmen(customer.salesmanName ?? '');
  }

  protected reset(): void {
    this.clearSelectedImage();
    this.editingId.set(null);
    this.currentImageUrl.set(null);
    this.customerImagePreview.set(null);
    this.draft.set(emptyDraft());
  }

  protected onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) {
      this.clearSelectedImage();
      this.restoreImagePreview();
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        file.size > 5 * 1024 * 1024) {
      this.errorMessage.set('Gambar harus JPEG, PNG, atau WebP dan maksimal 5 MiB.');
      input.value = '';
      this.clearSelectedImage();
      this.restoreImagePreview();
      return;
    }

    this.errorMessage.set('');
    this.revokeSelectedImageObjectUrl();
    const previewUrl = URL.createObjectURL(file);
    this.selectedImageObjectUrl.set(previewUrl);
    this.customerImagePreview.set(previewUrl);
    this.selectedImage.set(file);
  }

  protected removeCustomerImage(): void {
    const id = this.editingId();
    if (!id) return;
    this.saving.set(true);
    this.errorMessage.set('');
    this.customersRepository.removeCustomerImage(id).subscribe({
      next: () => {
        this.currentImageUrl.set(null);
        this.customerImagePreview.set(null);
        this.successMessage.set('Gambar customer berhasil dihapus.');
        this.saving.set(false);
        this.loadCustomers();
      },
      error: (error: unknown) => this.fail(error, 'Gambar customer gagal dihapus.'),
    });
  }

  protected imageUrl(path: string | null): string | null {
    if (!path) return null;
    return /^(https?:|blob:|data:)/i.test(path) ? path : path.startsWith('/') ? path : `/${path}`;
  }

  protected deactivate(customer: Customer): void {
    if (!window.confirm(`Nonaktifkan ${customer.name}?`)) return;
    this.deactivatingId.set(customer.id);
    this.customersRepository.deactivateCustomer(customer.id).subscribe({
      next: () => {
        this.deactivatingId.set(null);
        this.successMessage.set(`${customer.name} berhasil dinonaktifkan.`);
        this.loadCustomers();
      },
      error: (error: unknown) => {
        this.deactivatingId.set(null);
        this.fail(error, 'Customer gagal dinonaktifkan.');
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

  private loadSalesmen(search = this.salesmanSearch()): void {
    this.pos.getSalesmen({ limit: 5, search }).subscribe({
      next: (result) => this.salesmen.set(result.data.filter((user) => user.active)),
      error: (error: unknown) => this.fail(error, 'Daftar salesman gagal dimuat.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }

  private customerSaved(wasEditing: boolean): void {
    this.saving.set(false);
    this.successMessage.set(
      wasEditing ? 'Customer berhasil diperbarui.' : 'Customer berhasil ditambahkan.',
    );
    this.reset();
    this.loadCustomers();
  }

  private clearSelectedImage(): void {
    this.revokeSelectedImageObjectUrl();
    this.selectedImage.set(null);
  }

  private revokeSelectedImageObjectUrl(): void {
    const url = this.selectedImageObjectUrl();
    if (url) URL.revokeObjectURL(url);
    this.selectedImageObjectUrl.set(null);
  }

  private restoreImagePreview(): void {
    this.customerImagePreview.set(this.currentImageUrl());
  }
}

function optionalText(value: unknown): string | null {
  const text = String(value ?? '').trim();
  return text || null;
}

function importSummary(entity: string, result: { created: number; failed: number; failures: string[] }): string {
  const details = result.failures.slice(0, 3).join(' ');
  return `Impor ${entity} selesai: ${result.created} berhasil, ${result.failed} gagal. ${details}`;
}
