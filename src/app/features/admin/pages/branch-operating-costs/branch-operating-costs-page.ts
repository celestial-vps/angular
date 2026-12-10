import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { BranchApiService } from '../../../../core/data-access/branch-api.service';
import { StoreOperationsApiService } from '../../../../core/data-access/store-operations-api.service';
import {
  BranchOperatingCost,
  BranchOperatingCostCategory,
  BranchOperatingCostTrend,
  BranchBudgetReportRow,
} from '../../../../shared/models/store-operations.models';
import { StoreBranch } from '../../../../shared/models/branch.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

const localDate = (date: Date): string => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
  selector: 'app-branch-operating-costs-page',
  templateUrl: './branch-operating-costs-page.html',
  styleUrl: './branch-operating-costs-page.scss',
})
export class BranchOperatingCostsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly branchesApi = inject(BranchApiService);
  private readonly operationsApi = inject(StoreOperationsApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly expenses = signal<BranchOperatingCost[]>([]);
  protected readonly trends = signal<BranchOperatingCostTrend[]>([]);
  protected readonly budgetRows = signal<BranchBudgetReportRow[]>([]);
  protected readonly budgetMonth = signal(new Date().toISOString().slice(0, 7));
  protected readonly budgetDraft = signal({
    category: 'utilities' as BranchOperatingCostCategory,
    budgetAmount: '',
    notes: '',
  });
  protected readonly from = signal(localDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  protected readonly to = signal(localDate(new Date()));
  protected readonly branchId = signal('');
  protected readonly draft = signal({
    category: 'utilities' as BranchOperatingCostCategory,
    description: '',
    amount: '',
    expenseDate: localDate(new Date()),
    reference: '',
    notes: '',
  });
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    this.branchesApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (branches) => {
        this.branches.set(branches.filter((branch) => branch.active));
        if (!this.branchId()) this.branchId.set(branches.find((branch) => branch.active)?.id ?? '');
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Daftar cabang tidak dapat dimuat.'),
    });
  }

  protected load(): void {
    if (!this.from() || !this.to() || this.from() > this.to()) {
      this.errorMessage.set('Rentang tanggal tidak valid.');
      return;
    }
    this.loading.set(true);
    this.errorMessage.set('');
    const branchId = this.branchId() || undefined;
    const from = this.from();
    const to = this.to();
    this.operationsApi.getBranchOperatingCosts({ branchId, from, to }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.expenses.set(result.data);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Biaya operasional tidak dapat dimuat.'),
    });
    this.operationsApi.getBranchOperatingCostTrends({ branchId, from, to }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (trends) => this.trends.set(trends),
      error: (error: unknown) => this.fail(error, 'Tren biaya tidak dapat dimuat.'),
    });
    this.loadBudgetReport();
  }

  protected loadBudgetReport(): void {
    const month = this.budgetMonth();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      this.errorMessage.set('Bulan anggaran tidak valid.');
      return;
    }
    this.operationsApi.getBranchBudgetReport({ month, branchId: this.branchId() || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (rows) => this.budgetRows.set(rows),
        error: (error: unknown) => this.fail(error, 'Laporan anggaran tidak dapat dimuat.'),
      });
  }

  protected saveBudget(): void {
    const branchId = this.branchId();
    const draft = this.budgetDraft();
    if (!branchId || !draft.budgetAmount || !Number.isFinite(Number(draft.budgetAmount)) || Number(draft.budgetAmount) < 0) {
      this.errorMessage.set('Masukkan anggaran cabang yang valid.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.operationsApi.saveBranchBudget({
      branchId,
      month: this.budgetMonth(),
      category: draft.category,
      budgetAmount: draft.budgetAmount,
      notes: draft.notes.trim() || null,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Anggaran berhasil disimpan.');
        this.loadBudgetReport();
      },
      error: (error: unknown) => this.fail(error, 'Anggaran tidak dapat disimpan.'),
    });
  }

  protected updateDraft<K extends keyof ReturnType<typeof this.draft>>(
    field: K,
    value: ReturnType<typeof this.draft>[K],
  ): void {
    this.draft.update((current) => ({ ...current, [field]: value }));
  }

  protected updateBudgetDraft<K extends keyof ReturnType<typeof this.budgetDraft>>(
    field: K,
    value: ReturnType<typeof this.budgetDraft>[K],
  ): void {
    this.budgetDraft.update((current) => ({ ...current, [field]: value }));
  }

  protected createExpense(): void {
    const draft = this.draft();
    const branchId = this.branchId();
    if (!branchId || !draft.description.trim() || !draft.amount || Number(draft.amount) <= 0) {
      this.errorMessage.set('Pilih cabang dan lengkapi keterangan serta jumlah biaya.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.operationsApi.createBranchOperatingCost({
      branchId,
      category: draft.category,
      description: draft.description.trim(),
      amount: draft.amount,
      expenseDate: draft.expenseDate,
      reference: draft.reference.trim() || null,
      notes: draft.notes.trim() || null,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Biaya cabang berhasil dicatat.');
        this.draft.update((value) => ({ ...value, description: '', amount: '', reference: '', notes: '' }));
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Biaya cabang tidak dapat disimpan.'),
    });
  }

  protected formatMoney(value: string | number): string {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(Number(value));
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected categoryLabel(category: BranchOperatingCostCategory): string {
    const labels: Record<BranchOperatingCostCategory, string> = {
      rent: 'Sewa',
      utilities: 'Utilitas',
      maintenance: 'Pemeliharaan',
      supplies: 'Perlengkapan',
      logistics: 'Logistik',
      marketing: 'Pemasaran',
      other: 'Lainnya',
    };
    return labels[category];
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }
}
