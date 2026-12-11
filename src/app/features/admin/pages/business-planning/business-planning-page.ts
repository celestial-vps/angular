import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { BranchApiService } from '../../../../core/data-access/branch-api.service';
import { BusinessPlanningApiService, BusinessPlanningInput, BusinessScenario, BusinessScenarioActuals } from '../../../../core/data-access/business-planning-api.service';
import { StoreBranch } from '../../../../shared/models/branch.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

@Component({
  selector: 'app-business-planning-page',
  templateUrl: './business-planning-page.html',
  styleUrl: './business-planning-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
})
export class BusinessPlanningPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly branchesApi = inject(BranchApiService);
  private readonly api = inject(BusinessPlanningApiService);
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly history = signal<BusinessScenario[]>([]);
  protected readonly scenario = signal<BusinessScenario | null>(null);
  protected readonly actuals = signal<BusinessScenarioActuals | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly draft = signal<BusinessPlanningInput>({
    name: 'Rencana bisnis', branchId: null, baselineMonths: 6, projectionMonths: 12,
    fallbackMonthlyRevenue: 0, fallbackMarginPct: 30, monthlyFixedCost: 0,
    monthlyHeadOfficeAllocation: 0,
    monthlySalesGrowthPct: 0, optimisticGrowthPct: 15, conservativeGrowthPct: -10,
    inflationPct: 0, supplierCostInflationPct: null, pricePassThroughPct: 0, openDaysPerMonth: 26,
    exchangeRateChangePct: 0, importedCostSharePct: 0, monthlyLaborCost: 0, wageIncreasePct: 0,
    supplierTransitionCost: 0, monthlyLogisticsCost: 0, logisticsIncreasePct: 0,
    currentHoursPerDay: 10, plannedHoursPerDay: 10, hoursSalesElasticity: 1,
    transactionsPerHourCapacity: 0, warehouseOrdersPerDay: 0, staffCount: 0, transactionsPerStaffPerHour: 0,
    averageBasket: 0, targetUtilizationPct: 70,
    startupCapital: 0, rentDepositCapital: 0, renovationCapital: 0, equipmentCapital: 0,
    initialInventoryCapital: 0, licensingCapital: 0, launchMarketingCapital: 0, workingCapitalReserve: 0,
    emergencyFundMonths: 3, stressSalesDropPct: 30, categoryMixShiftPct: 10,
    reviewDueAt: null, plannedOpeningDate: null, openingBudget: 0,
    minimumMarginPct: 15, targetMonthlyRevenue: 0,
  });
  protected readonly reviewNoteDraft = signal('');
  protected readonly openingStageDraft = signal('planning');
  protected readonly actualOpeningDateDraft = signal('');
  protected readonly actualStartupCapitalDraft = signal<number | null>(null);

  ngOnInit(): void {
    this.branchesApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (branches) => this.branches.set(branches.filter((branch) => branch.active)),
      error: (error: unknown) => this.fail(error, 'Daftar cabang gagal dimuat.'),
    });
    this.loadHistory();
  }

  protected update<K extends keyof BusinessPlanningInput>(key: K, value: BusinessPlanningInput[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected simulate(): void {
    this.error.set(''); this.success.set(''); this.actuals.set(null); this.saving.set(true);
    this.api.create(this.draft()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (scenario) => {
        this.scenario.set(scenario); this.saving.set(false);
        this.success.set('Skenario tersimpan. Asumsi dan hasil proyeksi dicatat sebagai snapshot.');
        this.loadHistory();
      },
      error: (error: unknown) => this.fail(error, 'Skenario tidak dapat disimpan.'),
    });
  }

  protected selectScenario(scenario: BusinessScenario): void {
    this.scenario.set(scenario); this.actuals.set(null); this.error.set('');
    this.reviewNoteDraft.set(scenario.reviewNote ?? '');
    this.openingStageDraft.set(scenario.openingStage ?? 'planning');
    this.actualOpeningDateDraft.set(scenario.actualOpeningDate?.slice(0, 10) ?? '');
    this.actualStartupCapitalDraft.set(scenario.actualStartupCapital);
  }

  protected reviewAssumptions(): void {
    const scenario = this.scenario();
    if (!scenario) return;
    this.api.review(scenario.id, { reviewDueAt: scenario.assumptions.reviewDueAt, reviewNote: this.reviewNoteDraft() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (updated) => {
          this.success.set('Tinjauan asumsi dicatat.');
          this.history.update((items) => items.map((item) => item.id === scenario.id ? { ...item, ...updated } : item));
          this.scenario.update((item) => item?.id === scenario.id ? { ...item, ...updated } : item);
        },
        error: (error: unknown) => this.fail(error, 'Tinjauan asumsi gagal dicatat.'),
      });
  }

  protected saveOpeningProgress(): void {
    const scenario = this.scenario();
    if (!scenario) return;
    this.api.updateOpeningProgress(scenario.id, {
      openingStage: this.openingStageDraft(),
      actualOpeningDate: this.actualOpeningDateDraft() || null,
      actualStartupCapital: this.actualStartupCapitalDraft(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (progress) => {
        this.success.set('Progres pembukaan cabang diperbarui.');
        this.history.update((items) => items.map((item) => item.id === scenario.id ? { ...item, ...progress } : item));
        this.scenario.update((item) => item?.id === scenario.id ? { ...item, ...progress } : item);
      },
      error: (error: unknown) => this.fail(error, 'Progres pembukaan cabang gagal diperbarui.'),
    });
  }

  protected loadActuals(): void {
    const scenario = this.scenario();
    if (!scenario) return;
    this.loading.set(true);
    this.api.compareActuals(scenario.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (actuals) => { this.actuals.set(actuals); this.loading.set(false); },
      error: (error: unknown) => this.fail(error, 'Realisasi belum dapat dimuat.'),
    });
  }

  protected money(value: number): string {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value ?? 0));
  }

  protected logout(): void {
    this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']), error: () => void this.router.navigate(['/login']) });
  }

  private loadHistory(): void {
    this.api.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.history.set(rows),
      error: (error: unknown) => this.fail(error, 'Riwayat skenario tidak dapat dimuat.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.error.set(apiErrorMessage(error, fallback));
    this.loading.set(false); this.saving.set(false);
  }
}
