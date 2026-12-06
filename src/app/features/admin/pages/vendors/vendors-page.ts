import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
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
import { normalizePhoneNumber } from '../../../../shared/utils/normalize-phone-number';

interface VendorDraft {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  active: boolean;
}

const emptyDraft = (): VendorDraft => ({
  name: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
  active: true,
});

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
    UiSpinner,
  ],
  selector: 'app-vendors-page',
  templateUrl: './vendors-page.html',
})
export class VendorsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly vendorsRepository = inject(VENDOR_REPOSITORY);
  private readonly router = inject(Router);

  protected readonly vendors = signal<Vendor[]>([]);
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

  ngOnInit(): void {
    this.load();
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

  protected edit(vendor: Vendor): void {
    this.editingId.set(vendor.id);
    this.draft.set({
      name: vendor.name,
      phone: vendor.phone ?? '',
      email: vendor.email ?? '',
      address: vendor.address ?? '',
      notes: vendor.notes ?? '',
      active: vendor.active,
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
