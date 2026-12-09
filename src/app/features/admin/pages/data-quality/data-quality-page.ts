import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { RAW_MATERIAL_REPOSITORY } from '../../application/raw-material-repository.token';
import { AccountingJournal } from '../../domain/models/accounting.models';
import { HrisEmployee } from '../../domain/models/hris.models';
import { InventoryBalance } from '../../domain/models/inventory.models';
import { RawMaterial } from '../../domain/models/raw-material.models';
import { Product } from '../../../../shared/models/product.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { buildDataQualityIssues, DataQualityIssue } from '../../../../shared/utils/data-quality';

interface PageResult<T> {
  data: T[];
  pagination: { total: number; limit: number };
}

interface Snapshot<T> {
  data: T[];
  total: number;
  complete: boolean;
  error: string | null;
}

const pageSize = 100;
const pageLimit = 10;

function loadPages<T>(load: (page: number) => Observable<PageResult<T>>): Observable<Snapshot<T>> {
  return load(1).pipe(
    switchMap((first) => {
      const totalPages = Math.max(1, Math.ceil(first.pagination.total / (first.pagination.limit || pageSize)));
      const pagesToLoad = Math.min(totalPages, pageLimit);
      const requests = Array.from({ length: pagesToLoad - 1 }, (_, index) => load(index + 2));
      return forkJoin([of(first), ...requests]).pipe(map((pages) => ({
        data: pages.flatMap((page) => page.data),
        total: first.pagination.total,
        complete: totalPages <= pageLimit,
        error: null,
      })));
    }),
    catchError((error: unknown) => of({
      data: [],
      total: 0,
      complete: false,
      error: apiErrorMessage(error, 'Data sumber gagal dimuat.'),
    })),
  );
}

function snapshotFor<T>(request: Observable<T[]>): Observable<Snapshot<T>> {
  return request.pipe(
    map((data) => ({ data, total: data.length, complete: true, error: null })),
    catchError((error: unknown) => of({
      data: [],
      total: 0,
      complete: false,
      error: apiErrorMessage(error, 'Data sumber gagal dimuat.'),
    })),
  );
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiAdminShell, UiButton],
  selector: 'app-data-quality-page',
  styleUrl: './data-quality-page.scss',
  templateUrl: './data-quality-page.html',
})
export class DataQualityPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(POS_REPOSITORY);
  private readonly rawMaterialsApi = inject(RAW_MATERIAL_REPOSITORY);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly hrisApi = inject(HrisApiService);
  private readonly accountingApi = inject(ACCOUNTING_REPOSITORY);
  protected readonly loading = signal(false);
  protected readonly issues = signal<DataQualityIssue[]>([]);
  protected readonly sourceStatuses = signal<Array<{ name: string; total: number; complete: boolean; error: string | null }>>([]);
  protected readonly checkedJournalRange = signal('');

  ngOnInit(): void {
    this.refresh();
  }

  protected refresh(): void {
    this.loading.set(true);
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - 365);
    const fromDate = localDate(from);
    const toDate = localDate(to);
    this.checkedJournalRange.set(`${fromDate} – ${toDate}`);

    forkJoin({
      products: loadPages<Product>((page) => this.productsApi.getProducts({ page, limit: pageSize })),
      rawMaterials: loadPages<RawMaterial>((page) => this.rawMaterialsApi.getRawMaterials({ page, limit: pageSize })),
      employees: loadPages<HrisEmployee>((page) => this.hrisApi.getEmployees({ page, limit: pageSize })),
      balances: loadPages<InventoryBalance>((page) => this.inventoryApi.getBalances({ page, limit: pageSize })),
      journals: snapshotFor<AccountingJournal>(this.accountingApi.getJournals(fromDate, toDate)),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      this.issues.set(buildDataQualityIssues({
        products: data.products.data,
        rawMaterials: data.rawMaterials.data,
        employees: data.employees.data,
        balances: data.balances.data,
        journals: data.journals.data,
      }));
      this.sourceStatuses.set([
        { name: 'Produk', ...data.products },
        { name: 'Bahan baku', ...data.rawMaterials },
        { name: 'Karyawan', ...data.employees },
        { name: 'Saldo stok', ...data.balances },
        { name: 'Jurnal 365 hari terakhir', ...data.journals },
      ]);
      this.loading.set(false);
    });
  }

  protected countBySeverity(severity: DataQualityIssue['severity']): number {
    return this.issues().filter((issue) => issue.severity === severity).length;
  }

  protected countSourceProblems(): number {
    return this.sourceStatuses().filter((item) => item.error !== null || !item.complete).length;
  }

  protected logout(): void {
    this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']) });
  }
}

function localDate(date: Date): string {
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}
