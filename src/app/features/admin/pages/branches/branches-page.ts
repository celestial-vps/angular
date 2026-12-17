import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { BranchApiService } from '../../../../core/data-access/branch-api.service';
import { BranchRequest, StoreBranch } from '../../../../shared/models/branch.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

const emptyBranch = (): BranchRequest => ({
  code: '',
  name: '',
  address: '',
  phone: '',
  timezone: 'Asia/Jakarta',
  geofenceLatitude: null,
  geofenceLongitude: null,
  geofenceRadiusMeters: null,
});

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, UiAdminShell, UiButton, UiFormField],
  selector: 'app-branches-page',
  styleUrl: './branches-page.scss',
  templateUrl: './branches-page.html',
})
export class BranchesPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(BranchApiService);
  private readonly router = inject(Router);
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly form = signal<BranchRequest>(emptyBranch());
  protected readonly editingId = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (branches) => {
        this.branches.set(branches);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Daftar cabang gagal dimuat.'));
        this.loading.set(false);
      },
    });
  }

  protected updateField<K extends keyof BranchRequest>(field: K, value: BranchRequest[K]): void {
    this.form.update((form) => ({ ...form, [field]: value }));
  }

  protected edit(branch: StoreBranch): void {
    this.editingId.set(branch.id);
    this.form.set({
      code: branch.code,
      name: branch.name,
      address: branch.address ?? '',
      phone: branch.phone ?? '',
      timezone: branch.timezone,
      geofenceLatitude: branch.geofenceLatitude === null ? null : Number(branch.geofenceLatitude),
      geofenceLongitude: branch.geofenceLongitude === null ? null : Number(branch.geofenceLongitude),
      geofenceRadiusMeters: branch.geofenceRadiusMeters,
    });
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  protected reset(): void {
    this.editingId.set(null);
    this.form.set(emptyBranch());
    this.errorMessage.set('');
  }

  protected save(): void {
    const form = this.form();
    const request: BranchRequest = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      address: form.address?.trim() || null,
      phone: form.phone?.trim() || null,
      timezone: form.timezone?.trim() || 'Asia/Jakarta',
      geofenceLatitude: form.geofenceLatitude === null || form.geofenceLatitude === undefined ? null : Number(form.geofenceLatitude),
      geofenceLongitude: form.geofenceLongitude === null || form.geofenceLongitude === undefined ? null : Number(form.geofenceLongitude),
      geofenceRadiusMeters: form.geofenceRadiusMeters === null || form.geofenceRadiusMeters === undefined ? null : Number(form.geofenceRadiusMeters),
    };
    if (!request.code || !request.name) {
      this.errorMessage.set('Kode dan nama cabang wajib diisi.');
      return;
    }

    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    const id = this.editingId();
    const operation = id ? this.api.update(id, request) : this.api.create(request);
    operation.subscribe({
      next: () => {
        this.saving.set(false);
        this.reset();
        this.successMessage.set(id ? 'Cabang berhasil diperbarui.' : 'Cabang berhasil ditambahkan.');
        this.load();
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Cabang gagal disimpan.'));
        this.saving.set(false);
      },
    });
  }

  protected toggleActive(branch: StoreBranch): void {
    const active = !branch.active;
    if (!window.confirm(`${active ? 'Aktifkan' : 'Nonaktifkan'} cabang ${branch.name}?`)) return;
    this.api.update(branch.id, { active }).subscribe({
      next: () => {
        this.successMessage.set(`Cabang ${branch.name} berhasil ${active ? 'diaktifkan' : 'dinonaktifkan'}.`);
        this.load();
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Status cabang gagal diperbarui.')),
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']) });
  }
}
