import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { CustomerPrivacyApiService } from '../../../../core/data-access/customer-privacy-api.service';
import {
  CustomerPrivacyDataCategory,
  CustomerPrivacyRequest,
  CustomerPrivacyRetentionCandidate,
  CustomerPrivacyRetentionPolicy,
  CustomerSupportRetentionCandidate,
} from '../../../../shared/models/customer-privacy.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

type PolicyDraft = Omit<CustomerPrivacyRetentionPolicy, 'updatedAt'>;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton],
  selector: 'app-customer-privacy-admin-page',
  template: `
    <app-admin-shell title="Privasi dan retensi pelanggan"
      description="Tinjau permintaan data pelanggan dan kebijakan retensi."
      [errorMessage]="errorMessage()" (logout)="logout()" (dismissError)="errorMessage.set('')">
      @if (successMessage()) { <p class="admin-success" role="status">{{ successMessage() }}</p> }
      <section class="admin-section">
        <div class="admin-section-heading">
          <div class="section-icon product-section-icon">◇</div>
          <div><h2>Permintaan pelanggan</h2><p>Anonimisasi hanya berjalan setelah persetujuan dan pemeriksaan saldo.</p></div>
        </div>
        @if (loading()) { <div class="admin-empty">Memuat permintaan...</div> }
        <div class="admin-table-scroll"><table class="admin-table">
          <thead><tr><th>PELANGGAN</th><th>JENIS</th><th>STATUS</th><th>ALASAN</th><th>DIAJUKAN</th><th>EKSPOR TERAKHIR</th><th>TINDAKAN</th></tr></thead>
          <tbody>
            @for (request of requests(); track request.id) {
              <tr>
                <td>{{ request.customerName || request.customerId }}</td>
                <td>{{ request.requestType === 'access' ? 'Salinan data' : 'Anonimisasi' }}</td>
                <td>{{ statusLabel(request.status) }}</td>
                <td>{{ request.reason || '—' }} @if (request.decisionNote) {<small>{{ request.decisionNote }}</small>}</td>
                <td>{{ request.createdAt | date:'medium' }}</td>
                <td>{{ request.lastExportedAt ? (request.lastExportedAt | date:'medium') : '—' }}</td>
                <td class="privacy-actions">
                  @if (request.status === 'submitted') {
                    <app-button buttonClass="admin-primary-button" type="button" [disabled]="busyId() === request.id"
                      (click)="review(request, 'approve')">Setujui</app-button>
                    <app-button buttonClass="admin-secondary-button" type="button" [disabled]="busyId() === request.id"
                      (click)="review(request, 'reject')">Tolak</app-button>
                  } @else if (request.status === 'approved') {
                    <app-button buttonClass="admin-primary-button" type="button" [disabled]="busyId() === request.id"
                      (click)="complete(request)">Selesaikan</app-button>
                  }
                </td>
              </tr>
            } @empty {
              @if (!loading()) { <tr><td colspan="7">Belum ada permintaan.</td></tr> }
            }
          </tbody>
        </table></div>
      </section>

      <section class="admin-section">
        <div class="admin-section-heading">
          <div class="section-icon product-section-icon">◷</div>
          <div><h2>Kebijakan retensi</h2><p>Pengaturan ini membantu menampilkan kandidat; penghapusan otomatis tidak dijalankan.</p></div>
        </div>
        <div class="admin-table-scroll"><table class="admin-table">
          <thead><tr><th>KATEGORI</th><th>HARI</th><th>LANDASAN</th><th>AKTIF</th><th></th></tr></thead>
          <tbody>
            @for (category of categories; track category.key) {
              <tr>
                <td>{{ category.label }}</td>
                <td><input type="number" min="1" max="36500" [ngModel]="drafts()[category.key].retentionDays"
                  (ngModelChange)="updateDraft(category.key, 'retentionDays', $event)" [name]="category.key + '-days'"></td>
                <td><input type="text" maxlength="500" [ngModel]="drafts()[category.key].legalBasis"
                  (ngModelChange)="updateDraft(category.key, 'legalBasis', $event)" [name]="category.key + '-basis'"></td>
                <td><input type="checkbox" [ngModel]="drafts()[category.key].enabled"
                  (ngModelChange)="updateDraft(category.key, 'enabled', $event)" [name]="category.key + '-enabled'"></td>
                <td><app-button buttonClass="admin-primary-button" type="button"
                  [disabled]="busyId() === category.key" (click)="savePolicy(category.key)">Simpan</app-button></td>
              </tr>
            }
          </tbody>
        </table></div>
      </section>

      <section class="admin-section">
        <div class="admin-section-heading">
          <div class="section-icon product-section-icon">⌕</div>
          <div><h2>Kandidat profil melewati retensi</h2>
            <p>{{ candidatesEnabled() ? 'Periksa kandidat sebelum menindaklanjuti permintaan.' : 'Aktifkan kebijakan profil pelanggan untuk menampilkan kandidat.' }}</p>
          </div>
        </div>
        @if (candidatesEnabled()) {
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>PELANGGAN</th><th>EMAIL</th><th>TELEPON</th><th>AKTIVITAS PROFIL</th><th>PENJUALAN TERAKHIR</th></tr></thead>
            <tbody>
              @for (candidate of candidates(); track candidate.id) {
                <tr><td>{{ candidate.name }}</td><td>{{ candidate.email || '—' }}</td><td>{{ candidate.phone || '—' }}</td>
                  <td>{{ candidate.lastProfileUpdate | date:'mediumDate' }}</td><td>{{ candidate.lastSaleAt ? (candidate.lastSaleAt | date:'mediumDate') : 'Tidak ada' }}</td></tr>
              } @empty { <tr><td colspan="5">Tidak ada kandidat yang memenuhi syarat.</td></tr> }
            </tbody>
          </table></div>
        }
      </section>

      <section class="admin-section">
        <div class="admin-section-heading">
          <div class="section-icon product-section-icon">⌕</div>
          <div><h2>Kandidat konten dukungan</h2>
            <p>{{ supportCandidatesEnabled() ? 'Hanya tiket selesai yang melewati masa retensi. Redaksi manual tidak dapat dibatalkan.' : 'Aktifkan kebijakan konten dukungan untuk menampilkan kandidat.' }}</p>
          </div>
        </div>
        @if (supportCandidatesEnabled()) {
          <label>Alasan tinjauan
            <input type="text" maxlength="1000" [ngModel]="retentionReviewReason()"
              (ngModelChange)="retentionReviewReason.set($event)" name="retentionReviewReason">
          </label>
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>SUBJEK</th><th>STATUS</th><th>AKTIVITAS TERAKHIR</th><th>PESAN</th><th>TINDAKAN</th></tr></thead>
            <tbody>
              @for (candidate of supportCandidates(); track candidate.id) {
                <tr><td>{{ candidate.subject }}</td><td>{{ candidate.status }}</td>
                  <td>{{ candidate.lastActivity | date:'mediumDate' }}</td><td>{{ candidate.messageCount }}</td>
                  <td><app-button buttonClass="admin-secondary-button" type="button"
                    [disabled]="busyId() === candidate.id || retentionReviewReason().trim().length < 5"
                    (click)="redactSupportContent(candidate)">Redaksi konten</app-button></td></tr>
              } @empty { <tr><td colspan="5">Tidak ada tiket dukungan yang memenuhi syarat.</td></tr> }
            </tbody>
          </table></div>
        }
        @if (marketingRetentionConfigured()) {
          <p class="admin-empty">Kebijakan preferensi pemasaran tersimpan, tetapi belum ada sumber data pemasaran terpisah yang aman untuk diproses. Persetujuan notifikasi transaksi dipertahankan sebagai bukti.</p>
        }
      </section>
    </app-admin-shell>
  `,
  styles: [`
    .privacy-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .admin-table input[type="number"] { width: 90px; }
    .admin-table input[type="text"] { min-width: 190px; width: 100%; }
    .admin-table small { display: block; color: #69738a; }
    .admin-success { padding: 12px 16px; border-radius: 9px; background: #eaf8f0; color: #236a42; }
  `],
})
export class CustomerPrivacyAdminPage implements OnInit {
  private readonly api = inject(CustomerPrivacyApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly categories: Array<{ key: CustomerPrivacyDataCategory; label: string }> = [
    { key: 'customer_profiles', label: 'Profil pelanggan' },
    { key: 'support_content', label: 'Konten dukungan' },
    { key: 'marketing_preferences', label: 'Preferensi pemasaran' },
  ];
  protected readonly requests = signal<CustomerPrivacyRequest[]>([]);
  protected readonly candidates = signal<CustomerPrivacyRetentionCandidate[]>([]);
  protected readonly candidatesEnabled = signal(false);
  protected readonly supportCandidates = signal<CustomerSupportRetentionCandidate[]>([]);
  protected readonly supportCandidatesEnabled = signal(false);
  protected readonly marketingRetentionConfigured = signal(false);
  protected readonly retentionReviewReason = signal('');
  protected readonly loading = signal(true);
  protected readonly busyId = signal<string | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly drafts = signal<Record<CustomerPrivacyDataCategory, PolicyDraft>>({
    customer_profiles: { dataCategory: 'customer_profiles', retentionDays: 1095, legalBasis: '', enabled: false },
    support_content: { dataCategory: 'support_content', retentionDays: 1095, legalBasis: '', enabled: false },
    marketing_preferences: { dataCategory: 'marketing_preferences', retentionDays: 1095, legalBasis: '', enabled: false },
  });

  ngOnInit(): void {
    this.load();
  }

  protected updateDraft<K extends keyof PolicyDraft>(
    category: CustomerPrivacyDataCategory,
    field: K,
    value: PolicyDraft[K],
  ): void {
    this.drafts.update((drafts) => ({
      ...drafts,
      [category]: { ...drafts[category], [field]: value },
    }));
  }

  protected review(request: CustomerPrivacyRequest, decision: 'approve' | 'reject'): void {
    this.busyId.set(request.id);
    this.errorMessage.set('');
    this.api.reviewRequest(request.id, decision, '').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busyId.set(null);
        this.successMessage.set(`Permintaan ${decision === 'approve' ? 'disetujui' : 'ditolak'}.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Permintaan tidak dapat ditinjau.'),
    });
  }

  protected complete(request: CustomerPrivacyRequest): void {
    if (request.requestType === 'erasure'
      && !window.confirm('Anonimkan data pribadi pelanggan ini? Tindakan ini tidak dapat dibatalkan.')) return;
    this.busyId.set(request.id);
    this.errorMessage.set('');
    this.api.completeRequest(request.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busyId.set(null);
        this.successMessage.set(request.requestType === 'erasure'
          ? 'Data pribadi pelanggan telah dianonimkan.'
          : 'Permintaan akses ditandai selesai.');
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Permintaan tidak dapat diselesaikan.'),
    });
  }

  protected savePolicy(category: CustomerPrivacyDataCategory): void {
    const policy = this.drafts()[category];
    if (!policy.legalBasis.trim() || policy.retentionDays < 1) {
      this.errorMessage.set('Isi masa retensi dan landasan kebijakan yang valid.');
      return;
    }
    this.busyId.set(category);
    this.errorMessage.set('');
    this.api.saveRetentionPolicy({ ...policy, legalBasis: policy.legalBasis.trim() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.busyId.set(null);
          this.successMessage.set('Kebijakan retensi disimpan. Penghapusan otomatis tidak dijalankan.');
          this.loadCandidates();
        },
        error: (error: unknown) => this.fail(error, 'Kebijakan retensi gagal disimpan.'),
      });
  }

  protected redactSupportContent(candidate: CustomerSupportRetentionCandidate): void {
    const reason = this.retentionReviewReason().trim();
    if (reason.length < 5) {
      this.errorMessage.set('Masukkan alasan tinjauan minimal 5 karakter.');
      return;
    }
    if (!window.confirm(`Redaksi subjek dan seluruh pesan pada tiket "${candidate.subject}"? Tindakan ini tidak dapat dibatalkan.`)) return;
    this.busyId.set(candidate.id);
    this.errorMessage.set('');
    this.api.redactExpiredSupportTicket(candidate.id, reason).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busyId.set(null);
        this.retentionReviewReason.set('');
        this.successMessage.set('Konten tiket dukungan telah diredaksi; riwayat audit tiket tetap dipertahankan.');
        this.loadCandidates();
      },
      error: (error: unknown) => this.fail(error, 'Konten tiket dukungan tidak dapat diredaksi.'),
    });
  }

  protected statusLabel(status: CustomerPrivacyRequest['status']): string {
    return {
      submitted: 'Menunggu',
      approved: 'Disetujui',
      rejected: 'Ditolak',
      completed: 'Selesai',
    }[status];
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  private load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.listRequests().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => {
        this.requests.set(page.data);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Permintaan privasi gagal dimuat.'),
    });
    this.api.listRetentionPolicies().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (policies) => {
        this.drafts.update((current) => {
          const next = { ...current };
          for (const policy of policies) next[policy.dataCategory] = { ...policy };
          return next;
        });
      },
      error: (error: unknown) => this.fail(error, 'Kebijakan retensi gagal dimuat.'),
    });
    this.loadCandidates();
  }

  private loadCandidates(): void {
    this.api.listRetentionCandidates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.candidates.set(result.data);
        this.candidatesEnabled.set(result.enabled);
        this.supportCandidates.set(result.supportContent.data);
        this.supportCandidatesEnabled.set(result.supportContent.enabled);
        this.marketingRetentionConfigured.set(result.marketingPreferences.enabled);
      },
      error: (error: unknown) => this.fail(error, 'Kandidat retensi gagal dimuat.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.busyId.set(null);
    this.loading.set(false);
    this.errorMessage.set(apiErrorMessage(error, fallback));
  }
}
