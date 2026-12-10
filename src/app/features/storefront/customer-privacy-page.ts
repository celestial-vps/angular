import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CustomerPrivacyApiService } from '../../core/data-access/customer-privacy-api.service';
import { CustomerMarketingChannel, CustomerMarketingPreferences, CustomerPrivacyRequest, CustomerPrivacyRequestType } from '../../shared/models/customer-privacy.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, RouterLink],
  selector: 'app-customer-privacy-page',
  styleUrl: './storefront.scss',
  template: `
    <main class="store-page">
      <header class="store-header">
        <a class="store-brand" routerLink="/shop">KASIR<span>.</span></a>
        <nav class="store-nav" aria-label="Navigasi privasi">
          <a routerLink="/shop/orders">Portal pelanggan</a>
          <a routerLink="/shop">Lanjut belanja</a>
        </nav>
      </header>
      <section class="store-hero">
        <p class="store-eyebrow">PRIVASI PELANGGAN</p>
        <h1>Kelola data pribadi Anda</h1>
        <p>Ajukan salinan data atau permintaan anonimisasi. Permintaan akan ditinjau sebelum diproses.</p>
      </section>
      @if (errorMessage()) { <p class="store-error" role="alert">{{ errorMessage() }}</p> }
      @if (successMessage()) { <p class="store-success" role="status">{{ successMessage() }}</p> }

      <section class="account-card privacy-card">
        <h2>Preferensi pesan pemasaran</h2>
        <p>Anda dapat mengubah pilihan kapan saja. Pesan transaksi dan keamanan akun tetap dikirim.</p>
        <form class="store-form" (ngSubmit)="saveMarketingPreferences()">
          <label><input type="checkbox" [ngModel]="marketingPreferences().preferences.email.enabled" (ngModelChange)="setMarketingPreference('email', $event)" name="marketingEmail" /> Email</label>
          <label><input type="checkbox" [ngModel]="marketingPreferences().preferences.sms.enabled" (ngModelChange)="setMarketingPreference('sms', $event)" name="marketingSms" /> SMS</label>
          <label><input type="checkbox" [ngModel]="marketingPreferences().preferences.whatsapp.enabled" (ngModelChange)="setMarketingPreference('whatsapp', $event)" name="marketingWhatsapp" /> WhatsApp</label>
          <button class="store-button" type="submit" [disabled]="savingPreferences()">
            {{ savingPreferences() ? 'Menyimpan...' : 'Simpan pilihan' }}
          </button>
        </form>
        @if (marketingPreferences().history.length) {
          <h3>Riwayat persetujuan</h3>
          <ul class="order-items">
            @for (event of marketingPreferences().history; track event.id) {
              <li><span><strong>{{ channelLabel(event.channel) }}: {{ event.newConsent ? 'diaktifkan' : 'dinonaktifkan' }}</strong><small>{{ event.createdAt | date:'medium' }}</small></span></li>
            }
          </ul>
        }
      </section>

      <section class="account-card privacy-card">
        <h2>Ajukan permintaan</h2>
        <form class="store-form" (ngSubmit)="submitRequest()">
          <label for="privacyRequestType">Jenis permintaan</label>
          <select id="privacyRequestType" name="requestType"
            [ngModel]="requestType()" (ngModelChange)="requestType.set($event)">
            <option value="access">Salinan data pribadi</option>
            <option value="erasure">Anonimisasi akun dan data pribadi</option>
          </select>
          @if (requestType() === 'erasure') {
            <p class="muted">Saldo store credit, poin, dan piutang harus diselesaikan. Catatan keuangan dan audit yang wajib disimpan tidak dihapus.</p>
          }
          <label for="privacyReason">Catatan (opsional)</label>
          <textarea id="privacyReason" name="reason" rows="3" maxlength="1000"
            [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
          <button class="store-button" type="submit" [disabled]="saving()">
            {{ saving() ? 'Mengirim...' : 'Kirim permintaan' }}
          </button>
        </form>
      </section>

      <section class="account-card privacy-card">
        <h2>Riwayat permintaan</h2>
        @if (loading()) { <p>Memuat permintaan...</p> }
        @else if (requests().length) {
          <ul class="order-items">
            @for (request of requests(); track request.id) {
              <li class="privacy-request">
                <span>
                  <strong>{{ request.requestType === 'access' ? 'Salinan data' : 'Anonimisasi' }}</strong>
                  <small>{{ request.createdAt | date:'medium' }} · {{ statusLabel(request.status) }}</small>
                  @if (request.decisionNote) { <small>Catatan: {{ request.decisionNote }}</small> }
                </span>
                @if (request.requestType === 'access' && (request.status === 'approved' || request.status === 'completed')) {
                  <button class="store-button button-secondary privacy-download" type="button"
                    [disabled]="downloadingId() === request.id" (click)="downloadData(request)">
                    {{ downloadingId() === request.id ? 'Menyiapkan...' : 'Unduh data' }}
                  </button>
                }
              </li>
            }
          </ul>
        } @else { <p>Belum ada permintaan privasi.</p> }
      </section>
    </main>
  `,
  styles: [`
    .privacy-card { max-width: 860px; margin: 24px auto; }
    .privacy-card select, .privacy-card textarea { width: 100%; box-sizing: border-box; border: 1px solid #dce1ec; border-radius: 9px; padding: 11px 12px; background: #fff; font: inherit; }
    .privacy-request { align-items: center; }
    .privacy-request small { display: block; color: #758097; margin-top: 4px; }
    .privacy-download { width: auto; min-width: 120px; padding: 0 14px; }
    @media (max-width: 600px) { .privacy-request { align-items: flex-start; flex-direction: column; } }
  `],
})
export class CustomerPrivacyPage implements OnInit {
  private readonly api = inject(CustomerPrivacyApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly requests = signal<CustomerPrivacyRequest[]>([]);
  protected readonly requestType = signal<CustomerPrivacyRequestType>('access');
  protected readonly reason = signal('');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly downloadingId = signal<string | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly marketingPreferences = signal<CustomerMarketingPreferences>({
    preferences: {
      email: { enabled: false, changedAt: null },
      sms: { enabled: false, changedAt: null },
      whatsapp: { enabled: false, changedAt: null },
    },
    history: [],
  });
  protected readonly savingPreferences = signal(false);

  ngOnInit(): void {
    this.loadRequests();
    this.loadMarketingPreferences();
  }

  protected setMarketingPreference(channel: CustomerMarketingChannel, enabled: boolean): void {
    this.marketingPreferences.update((current) => ({
      ...current,
      preferences: { ...current.preferences, [channel]: { ...current.preferences[channel], enabled } },
    }));
  }

  protected channelLabel(channel: CustomerMarketingChannel): string {
    return { email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp' }[channel];
  }

  protected saveMarketingPreferences(): void {
    if (this.savingPreferences()) return;
    const { email, sms, whatsapp } = this.marketingPreferences().preferences;
    this.savingPreferences.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.updateMyMarketingPreferences({ email: email.enabled, sms: sms.enabled, whatsapp: whatsapp.enabled })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (preferences) => {
          this.marketingPreferences.set(preferences);
          this.savingPreferences.set(false);
          this.successMessage.set('Preferensi pemasaran berhasil disimpan.');
        },
        error: (error: unknown) => {
          this.savingPreferences.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Preferensi pemasaran gagal disimpan.'));
        },
      });
  }

  protected submitRequest(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.createMyRequest(this.requestType(), this.reason()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.reason.set('');
        this.successMessage.set('Permintaan berhasil dikirim dan menunggu peninjauan.');
        this.loadRequests();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Permintaan privasi gagal dikirim.'));
      },
    });
  }

  protected downloadData(request: CustomerPrivacyRequest): void {
    if (this.downloadingId()) return;
    this.downloadingId.set(request.id);
    this.errorMessage.set('');
    this.api.exportMyData(request.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `data-pribadi-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(url);
        this.downloadingId.set(null);
      },
      error: (error: unknown) => {
        this.downloadingId.set(null);
        this.errorMessage.set(apiErrorMessage(error, 'Ekspor data gagal dibuat.'));
      },
    });
  }

  protected statusLabel(status: CustomerPrivacyRequest['status']): string {
    return {
      submitted: 'Menunggu peninjauan',
      approved: 'Disetujui',
      rejected: 'Ditolak',
      completed: 'Selesai',
    }[status];
  }

  private loadRequests(): void {
    this.loading.set(true);
    this.api.listMyRequests().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => {
        this.requests.set(page.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Riwayat permintaan tidak dapat dimuat.'));
      },
    });
  }

  private loadMarketingPreferences(): void {
    this.api.getMyMarketingPreferences().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (preferences) => this.marketingPreferences.set(preferences),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Preferensi pemasaran tidak dapat dimuat.')),
    });
  }
}
