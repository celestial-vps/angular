import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { PRODUCT_CATEGORY_REPOSITORY } from '../../application/product-category-repository.token';
import { ProductCategory } from '../../domain/models/product-category.models';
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
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { importSpreadsheetRows } from '../../../../shared/utils/spreadsheet-import';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';

interface CategoryDraft {
  name: string;
  description: string;
  active: boolean;
}

const emptyDraft = (): CategoryDraft => ({ name: '', description: '', active: true });

const categoryImportColumns: SpreadsheetImportColumn[] = [
  { key: 'name', label: 'Nama Kategori', required: true },
  { key: 'description', label: 'Deskripsi' },
  { key: 'active', label: 'Aktif', type: 'boolean' },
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
    UiSpinner,
    SpreadsheetImport,
  ],
  selector: 'app-product-categories-page',
  templateUrl: './product-categories-page.html',
})
export class ProductCategoriesPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly repository = inject(PRODUCT_CATEGORY_REPOSITORY);
  private readonly router = inject(Router);

  protected readonly categories = signal<ProductCategory[]>([]);
  protected readonly draft = signal<CategoryDraft>(emptyDraft());
  protected readonly editingId = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = 5;
  protected readonly total = signal(0);
  protected readonly sortBy = signal('name');
  protected readonly sortOrder = signal<'asc' | 'desc'>('asc');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly importing = signal(false);
  protected readonly importColumns = categoryImportColumns;

  ngOnInit(): void {
    this.load();
  }

  protected update<K extends keyof CategoryDraft>(key: K, value: CategoryDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected load(): void {
    this.loading.set(true);
    this.repository.getProductCategories({
      page: this.page(),
      limit: this.pageSize,
      search: this.search(),
      includeInactive: true,
      sortBy: this.sortBy(),
      sortOrder: this.sortOrder(),
    }).subscribe({
      next: (result) => {
        this.categories.set(result.data);
        this.total.set(result.pagination.total);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Daftar kategori gagal dimuat.'),
    });
  }

  protected searchCategories(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.load();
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

  protected edit(category: ProductCategory): void {
    this.editingId.set(category.id);
    this.draft.set({
      name: category.name,
      description: category.description ?? '',
      active: category.active,
    });
  }

  protected reset(): void {
    this.editingId.set(null);
    this.draft.set(emptyDraft());
  }

  protected save(): void {
    const form = this.draft();
    const request = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      active: form.active,
    };
    if (!request.name) {
      this.errorMessage.set('Nama kategori wajib diisi.');
      return;
    }

    this.saving.set(true);
    this.errorMessage.set('');
    const id = this.editingId();
    const operation = id
      ? this.repository.updateProductCategory(id, request)
      : this.repository.createProductCategory(request);
    operation.subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(id ? 'Kategori berhasil diperbarui.' : 'Kategori berhasil ditambahkan.');
        this.reset();
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Kategori gagal disimpan.'),
    });
  }

  protected importCategories(rows: SpreadsheetRecord[]): void {
    this.importing.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, (row) => {
      const name = String(row['name'] ?? '').trim();
      if (!name) throw new Error('Nama kategori wajib diisi.');
      return this.repository.createProductCategory({
        name,
        description: optionalText(row['description']),
        active: row['active'] === null ? true : row['active'] === true,
      });
    }).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.page.set(1);
        this.load();
        if (result.failed) {
          this.errorMessage.set(importSummary(result));
        } else {
          this.successMessage.set(`${result.created} kategori berhasil diimpor.`);
        }
      },
      error: (error: unknown) => {
        this.importing.set(false);
        this.fail(error, 'Impor kategori gagal.');
      },
    });
  }

  protected deactivate(category: ProductCategory): void {
    if (!window.confirm(`Nonaktifkan kategori ${category.name}?`)) return;
    this.repository.deactivateProductCategory(category.id).subscribe({
      next: () => {
        this.successMessage.set(`Kategori ${category.name} berhasil dinonaktifkan.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Kategori gagal dinonaktifkan.'),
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

function importSummary(result: { created: number; failed: number; failures: string[] }): string {
  const details = result.failures.length ? ` ${result.failures.join(' ')}` : '';
  return `${result.created} kategori berhasil, ${result.failed} gagal.${details}`;
}
