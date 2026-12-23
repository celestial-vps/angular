import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchApiService } from '../../../core/data-access/branch-api.service';
import { PlatformGovernanceApiService, BranchFeatureFlag, FeatureFlagEvaluation, SchemaDriftReport } from '../../../core/data-access/platform-governance-api.service';
import { StoreBranch } from '../../../shared/models/branch.models';
import { UiAdminShell } from '../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, UiAdminShell],
  selector: 'app-platform-governance-page',
  templateUrl: './platform-governance-page.html',
  styleUrl: './platform-governance-page.scss',
})
export class PlatformGovernancePage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly branchesApi = inject(BranchApiService);
  private readonly api = inject(PlatformGovernanceApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly flags = signal<BranchFeatureFlag[]>([]);
  protected readonly drift = signal<SchemaDriftReport | null>(null);
  protected readonly draft = signal({ branchId: '', featureKey: '', enabled: false, rolloutPercent: 100, notes: '' });
  protected readonly evalDraft = signal({ branchId: '', featureKey: '' });
  protected readonly evalResult = signal<FeatureFlagEvaluation | null>(null);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    this.branchesApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (branches) => { const active = branches.filter((branch) => branch.active); this.branches.set(active); if (!this.draft().branchId) this.updateDraft('branchId', active[0]?.id ?? ''); },
      error: (error: unknown) => this.fail(error, 'Daftar cabang tidak dapat dimuat.'),
    });
    this.loadFlags(); this.loadDrift();
  }
  protected loadFlags(): void { this.api.listFeatureFlags().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (flags) => this.flags.set(flags), error: (error: unknown) => this.fail(error, 'Feature flag tidak dapat dimuat.') }); }
  protected loadDrift(): void { this.api.getSchemaDrift().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (report) => this.drift.set(report), error: (error: unknown) => this.fail(error, 'Laporan drift skema tidak dapat dimuat.') }); }
  protected updateDraft<K extends keyof ReturnType<typeof this.draft>>(key: K, value: ReturnType<typeof this.draft>[K]): void { this.draft.update((draft) => ({ ...draft, [key]: value })); }
  protected saveFlag(): void {
    const draft = this.draft();
    if (!draft.branchId || !/^[a-z][a-z0-9_.-]{1,99}$/.test(draft.featureKey.trim().toLowerCase())) { this.errorMessage.set('Pilih cabang dan gunakan key fitur minimal dua karakter.'); return; }
    this.saving.set(true); this.errorMessage.set('');
    this.api.setFeatureFlag({ ...draft, featureKey: draft.featureKey.trim().toLowerCase() }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.successMessage.set('Feature flag cabang tersimpan.'); this.updateDraft('featureKey', ''); this.loadFlags(); },
      error: (error: unknown) => this.fail(error, 'Feature flag tidak dapat disimpan.'),
    });
  }
  protected toggle(flag: BranchFeatureFlag): void {
    this.saving.set(true);
    this.api.setFeatureFlag({ branchId: flag.branchId, featureKey: flag.featureKey, enabled: !flag.enabled, rolloutPercent: flag.rolloutPercent, notes: flag.notes ?? '' }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.loadFlags(); }, error: (error: unknown) => this.fail(error, 'Status feature flag gagal diubah.'),
    });
  }
  protected updateEvalDraft(key: 'branchId' | 'featureKey', value: string): void { this.evalDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected evaluateFlag(): void {
    const { branchId, featureKey } = this.evalDraft();
    const key = featureKey.trim().toLowerCase();
    if (!branchId || !/^[a-z][a-z0-9_.-]{1,99}$/.test(key)) { this.errorMessage.set('Pilih cabang dan isi key fitur yang valid.'); return; }
    this.saving.set(true); this.errorMessage.set(''); this.evalResult.set(null);
    this.api.evaluateFeatureFlag({ branchId, featureKey: key }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => { this.saving.set(false); this.evalResult.set(result); },
      error: (error: unknown) => this.fail(error, 'Feature flag tidak dapat dievaluasi.'),
    });
  }
  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
  private fail(error: unknown, fallback: string): void { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, fallback)); }
}
