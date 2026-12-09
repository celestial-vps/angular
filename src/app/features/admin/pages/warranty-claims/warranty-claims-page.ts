import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProductWarrantyApiService } from '../../../../core/data-access/product-warranty-api.service';
import { ProductWarrantyClaim, WarrantyClaimStatus } from '../../domain/models/product-warranty.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

const nextStatuses: Record<WarrantyClaimStatus, WarrantyClaimStatus[]> = {
  submitted: ['inspection', 'rejected'],
  inspection: ['repairing', 'rejected'],
  repairing: ['ready', 'rejected'],
  ready: ['repairing', 'completed'],
  completed: [],
  rejected: [],
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton, UiFormField],
  selector: 'app-warranty-claims-page',
  templateUrl: './warranty-claims-page.html',
})
export class WarrantyClaimsPage implements OnInit {
  private readonly api = inject(ProductWarrantyApiService);
  protected readonly claims = signal<ProductWarrantyClaim[]>([]);
  protected readonly selectedClaimId = signal('');
  protected readonly statusFilter = signal<WarrantyClaimStatus | 'all'>('all');
  protected readonly statusDraft = signal<WarrantyClaimStatus | ''>('');
  protected readonly resolutionNotes = signal('');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    this.loadClaims();
  }

  protected availableStatuses(status: WarrantyClaimStatus): WarrantyClaimStatus[] {
    return nextStatuses[status];
  }

  protected statusLabel(status: WarrantyClaimStatus): string {
    return ({
      submitted: 'Diajukan',
      inspection: 'Pemeriksaan',
      repairing: 'Dalam perbaikan',
      ready: 'Siap diambil',
      completed: 'Selesai',
      rejected: 'Ditolak',
    })[status];
  }

  protected loadClaims(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.getAll(1, 100, this.statusFilter()).subscribe({
      next: (page) => {
        this.claims.set(page.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Daftar klaim garansi gagal dimuat.'));
        this.loading.set(false);
      },
    });
  }

  protected selectClaim(claim: ProductWarrantyClaim): void {
    this.selectedClaimId.set(claim.id);
    this.statusDraft.set(this.availableStatuses(claim.status)[0] ?? '');
    this.resolutionNotes.set(claim.resolutionNotes ?? '');
  }

  protected saveStatus(claim: ProductWarrantyClaim): void {
    const status = this.statusDraft();
    if (!status || !this.availableStatuses(claim.status).includes(status)) {
      this.errorMessage.set('Pilih status layanan berikutnya yang valid.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.api.updateStatus(claim.id, {
      status,
      resolutionNotes: this.resolutionNotes().trim() || null,
    }).subscribe({
      next: (updated) => {
        this.claims.update((current) => current.map((item) => item.id === updated.id ? updated : item));
        this.successMessage.set('Status klaim dan riwayat servis berhasil diperbarui.');
        this.selectedClaimId.set('');
        this.saving.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Status klaim gagal diperbarui.'));
        this.saving.set(false);
      },
    });
  }
}
