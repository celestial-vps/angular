import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import {
  InventoryApproval,
  InventoryApprovalStatus,
} from '../../domain/models/inventory-approval.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton, UiFormField, UiPagination],
  selector: 'app-inventory-approvals-page',
  styleUrl: './inventory-approvals-page.scss',
  templateUrl: './inventory-approvals-page.html',
})
export class InventoryApprovalsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly inventory = inject(InventoryApiService);
  private readonly router = inject(Router);
  protected readonly approvals = signal<InventoryApproval[]>([]);
  protected readonly status = signal<InventoryApprovalStatus>('pending');
  protected readonly decisionNote = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = 20;
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly savingId = signal('');
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    this.load();
  }

  protected updateStatus(value: string): void {
    this.status.set(value as InventoryApprovalStatus);
    this.page.set(1);
    this.load();
  }

  protected updateDecisionNote(value: string): void {
    this.decisionNote.set(value);
  }

  protected canDecide(approval: InventoryApproval): boolean {
    const actorId = this.auth.user()?.id;
    return approval.requestedBy !== actorId && !(approval.approvalStep >= 1 && approval.firstApprovedBy === actorId);
  }

  protected approve(approval: InventoryApproval): void {
    if (!this.canDecide(approval)) {
      this.errorMessage.set('Pemohon tidak dapat menyetujui permintaannya sendiri.');
      return;
    }
    const completingApproval = approval.approvalStep >= 1;
    this.savingId.set(approval.id);
    this.errorMessage.set('');
    this.inventory.approve(approval.id, this.decisionNote().trim() || undefined).subscribe({
      next: () => this.completeDecision(completingApproval
        ? 'Tahap kedua disetujui dan perubahan inventory sudah diposting.'
        : 'Tahap pertama disetujui. Permintaan menunggu admin kedua.'),
      error: (error: unknown) => this.fail(error, 'Persetujuan gagal diproses.'),
    });
  }

  protected reject(approval: InventoryApproval): void {
    if (!this.canDecide(approval)) {
      this.errorMessage.set('Pemohon tidak dapat menolak permintaannya sendiri.');
      return;
    }
    const note = this.decisionNote().trim();
    if (note.length < 3) {
      this.errorMessage.set('Alasan penolakan wajib diisi minimal 3 karakter.');
      return;
    }
    this.savingId.set(approval.id);
    this.errorMessage.set('');
    this.inventory.reject(approval.id, note).subscribe({
      next: () => this.completeDecision('Permintaan ditolak.'),
      error: (error: unknown) => this.fail(error, 'Penolakan gagal diproses.'),
    });
  }

  protected requestSummary(approval: InventoryApproval): string {
    const payload = approval.payload;
    if (approval.requestType === 'adjustment') {
      return `${payload['direction'] === 'in' ? 'Tambah' : 'Kurangi'} ${payload['quantity']} ${payload['itemType']} · barang ${payload['itemId']} · lokasi ${payload['locationId']} · ${payload['reason']}`;
    }
    if (approval.requestType === 'writeoff') {
      return `Write-off ${payload['quantity']} ${payload['inventoryType']} · ${payload['reason']} · ${payload['occurredAt']}`;
    }
    return `Posting stock opname ${payload['stocktakeId']}`;
  }

  protected typeLabel(type: InventoryApproval['requestType']): string {
    if (type === 'adjustment') return 'Penyesuaian stok';
    if (type === 'writeoff') return 'Write-off';
    return 'Posting stock opname';
  }

  protected statusLabel(value: InventoryApproval['status']): string {
    if (value === 'pending') return 'Menunggu';
    if (value === 'approved') return 'Disetujui';
    return 'Ditolak';
  }

  protected pageCount(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    this.load();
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

  private load(): void {
    this.loading.set(true);
    this.inventory.getApprovals({
      page: this.page(),
      limit: this.pageSize,
      status: this.status(),
    }).subscribe({
      next: (result) => {
        this.approvals.set(result.data);
        this.total.set(result.pagination.total);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Daftar persetujuan inventory gagal dimuat.'),
    });
  }

  private completeDecision(message: string): void {
    this.savingId.set('');
    this.decisionNote.set('');
    this.successMessage.set(message);
    this.load();
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.savingId.set('');
  }
}
