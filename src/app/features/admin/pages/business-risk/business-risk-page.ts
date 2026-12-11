import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { BusinessDependencyMap, BusinessRisk, BusinessRiskApiService, BusinessRiskEvent, BranchClosureImpact, WarehouseClosureImpact } from '../../../../core/data-access/business-risk-api.service';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

@Component({
  selector: 'app-business-risk-page', templateUrl: './business-risk-page.html', styleUrl: './business-risk-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush, imports: [DatePipe, FormsModule, UiAdminShell],
})
export class BusinessRiskPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(BusinessRiskApiService);
  protected readonly dependencies = signal<BusinessDependencyMap | null>(null);
  protected readonly risks = signal<BusinessRisk[]>([]);
  protected readonly riskHistory = signal<BusinessRiskEvent[]>([]);
  protected readonly historyRiskId = signal('');
  protected readonly warehouseImpact = signal<WarehouseClosureImpact | null>(null);
  protected readonly branchImpact = signal<BranchClosureImpact | null>(null);
  protected readonly selectedWarehouseId = signal('');
  protected readonly selectedBranchId = signal('');
  protected readonly recipientBranchIds = signal<string[]>([]);
  protected readonly reroutePct = signal(0);
  protected readonly saving = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly draft = signal({
    branchId: '', title: '', category: 'supplier', severity: 3, likelihood: 3,
    ownerUserId: '', mitigation: '', reviewDueAt: '',
  });

  ngOnInit(): void { this.load(); }

  protected load(): void {
    this.loading.set(true); this.error.set('');
    this.api.dependencies().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => {
        this.dependencies.set(value);
        if (!this.selectedWarehouseId()) this.selectedWarehouseId.set(value.warehouses[0]?.id ?? '');
        if (!this.selectedBranchId()) this.selectedBranchId.set(value.branches[0]?.id ?? '');
        this.loading.set(false);
      }, error: (error: unknown) => this.fail(error, 'Peta dependensi gagal dimuat.'),
    });
    this.api.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.risks.set(rows), error: (error: unknown) => this.fail(error, 'Daftar risiko gagal dimuat.'),
    });
  }

  protected updateDraft<K extends keyof ReturnType<typeof this.draft>>(key: K, value: ReturnType<typeof this.draft>[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected createRisk(): void {
    const value = this.draft();
    this.saving.set(true); this.error.set(''); this.success.set('');
    this.api.create({ ...value, branchId: value.branchId || null, ownerUserId: value.ownerUserId || null,
      reviewDueAt: value.reviewDueAt || null }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.success.set('Risiko dicatat.'); this.draft.update((row) => ({ ...row, title: '', mitigation: '' })); this.load(); },
      error: (error: unknown) => this.fail(error, 'Risiko gagal disimpan.'),
    });
  }

  protected resolveRisk(risk: BusinessRisk): void {
    const reason = window.prompt('Catatan perubahan status risiko:', 'Risiko telah ditangani');
    if (reason === null) return;
    this.api.update(risk.id, { status: 'resolved', reason }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.success.set('Status risiko diperbarui.'); this.load(); },
      error: (error: unknown) => this.fail(error, 'Status risiko gagal diperbarui.'),
    });
  }

  protected showHistory(risk: BusinessRisk): void {
    this.historyRiskId.set(risk.id);
    this.api.history(risk.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.riskHistory.set(rows), error: (error: unknown) => this.fail(error, 'Riwayat risiko gagal dimuat.'),
    });
  }

  protected simulateWarehouse(): void {
    const id = this.selectedWarehouseId(); if (!id) return;
    this.api.simulateWarehouseClosure(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.warehouseImpact.set(result), error: (error: unknown) => this.fail(error, 'Simulasi penutupan gudang gagal.'),
    });
  }

  protected simulateBranch(): void {
    const id = this.selectedBranchId(); if (!id) return;
    this.api.simulateBranchClosure(id, this.reroutePct(), this.recipientBranchIds()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.branchImpact.set(result), error: (error: unknown) => this.fail(error, 'Simulasi penutupan cabang gagal.'),
    });
  }

  protected toggleRecipientBranch(branchId: string, checked: boolean): void {
    this.recipientBranchIds.update((ids) => checked
      ? [...new Set([...ids, branchId])]
      : ids.filter((id) => id !== branchId));
  }

  protected money(value: number): string { return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value ?? 0)); }
  protected logout(): void { this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']), error: () => void this.router.navigate(['/login']) }); }

  private fail(error: unknown, fallback: string): void { this.error.set(apiErrorMessage(error, fallback)); this.loading.set(false); this.saving.set(false); }
}
