import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { CustomerAnalyticsApiService } from '../../../../core/data-access/customer-analytics-api.service';
import { CustomerRfmAnalytics } from '../../../../shared/models/customer-analytics.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

function localDate(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton, UiFormField],
  selector: 'app-customer-rfm-page',
  template: `
    <app-admin-shell title="Analitik pelanggan RFM" description="Segmentasi pelanggan berdasarkan transaksi selesai."
      [errorMessage]="errorMessage()" (logout)="logout()" (dismissError)="dismissError()">
      <section class="admin-section rfm-section">
        <div class="admin-section-heading">
          <div class="section-icon product-section-icon">♙</div>
          <div><h2>RFM dan nilai historis pelanggan</h2>
            <p>Kenali pelanggan aktif, pelanggan bernilai tinggi, dan pelanggan yang perlu ditindaklanjuti.</p></div>
        </div>
        <aside class="rfm-guide" aria-label="Penjelasan analitik RFM">
          <strong>RFM membantu menentukan prioritas layanan dan promosi pelanggan.</strong>
          <div class="rfm-guide-grid">
            <div><b>R · Terakhir belanja</b><span>Jumlah hari sejak transaksi selesai terakhir. Semakin sedikit harinya, semakin baru pelanggan berbelanja.</span></div>
            <div><b>F · Frekuensi</b><span>Jumlah transaksi selesai. Angka lebih tinggi berarti pelanggan lebih sering berbelanja.</span></div>
            <div><b>M · Nilai belanja</b><span>Total penjualan historis pelanggan. Ini bukan laba dan belum dikurangi retur.</span></div>
          </div>
          <p>Skor dan segmen menggabungkan ketiga ukuran ini untuk membantu memilih tindak lanjut yang sesuai.</p>
        </aside>
        <form class="rfm-filter" (ngSubmit)="applyFilters()">
          <app-form-field label="Hitung hingga" forId="rfmAsOf" [required]="true">
            <input id="rfmAsOf" name="rfmAsOf" type="date" required
              [ngModel]="asOf()" (ngModelChange)="asOf.set($event)" />
          </app-form-field>
          <app-button buttonClass="admin-primary-button" type="submit"
            [disabled]="loading()" [loading]="loading()">Hitung RFM</app-button>
        </form>
        @if (loading()) {
          <div class="admin-empty">Menghitung segmentasi pelanggan...</div>
        } @else if (report(); as result) {
          <div class="admin-summary-grid">
            <article class="admin-summary-card"><span>Pelanggan dianalisis</span><strong>{{ result.customerCount }}</strong></article>
            <article class="admin-summary-card"><span>Nilai penjualan historis</span><strong>{{ formatMoney(result.lifetimeValueTotal) }}</strong></article>
          </div>
          <h3>Ringkasan segmen</h3>
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>SEGMEN</th><th>PELANGGAN</th><th>NILAI HISTORIS</th></tr></thead>
            <tbody>
              @for (segment of segmentRows(); track segment.name) {
                <tr><td>{{ segment.name }}</td><td>{{ segment.customers }}</td><td>{{ formatMoney(segment.lifetimeValue) }}</td></tr>
              } @empty { <tr><td colspan="3">Belum ada data segmen.</td></tr> }
            </tbody>
          </table></div>
          <div class="rfm-pagination">
            <app-button buttonClass="admin-secondary-button" type="button" [disabled]="page() <= 1 || loading()"
              (click)="changePage(page() - 1)">Sebelumnya</app-button>
            <span>Halaman {{ page() }} dari {{ totalPages() }}</span>
            <app-button buttonClass="admin-secondary-button" type="button"
              [disabled]="page() * pageSize >= result.pagination.total || loading()"
              (click)="changePage(page() + 1)">Berikutnya</app-button>
          </div>
          <h3>Detail pelanggan ({{ result.pagination.total }})</h3>
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>PELANGGAN</th><th>TERAKHIR BELANJA</th><th>HARI</th><th>FREKUENSI</th><th>NILAI HISTORIS</th><th>RFM</th><th>SEGMEN</th></tr></thead>
            <tbody>
              @for (customer of result.data; track customer.id) {
                <tr><td>{{ customer.name }}<small>{{ customer.customerCode || customer.id.slice(0, 8) }}</small></td>
                  <td>{{ customer.lastPurchaseDate | date: 'mediumDate' }}</td><td>{{ customer.recencyDays }}</td>
                  <td>{{ customer.frequency }}</td><td>{{ formatMoney(customer.lifetimeValue) }}</td>
                  <td>{{ customer.rfmScore }}</td><td>{{ customer.segment }}</td></tr>
              } @empty { <tr><td colspan="7">Belum ada transaksi pelanggan pada periode ini.</td></tr> }
            </tbody>
          </table></div>
          <p class="accounting-note">Nilai historis adalah total penjualan selesai, bukan prediksi CLV dan belum dikurangi retur.</p>
        } @else {
          <div class="admin-empty">Pilih tanggal lalu hitung analitik pelanggan.</div>
        }
      </section>
    </app-admin-shell>
  `,
  styles: [`
    .rfm-section { display: grid; gap: 20px; padding: clamp(16px, 2.5vw, 28px); }
    .rfm-section > .admin-section-heading { margin: 0; }
    .rfm-guide { display: grid; gap: 12px; padding: 16px 18px; border: 1px solid #e3e5f2; border-radius: 12px; background: #f8f8ff; color: #393b52; }
    .rfm-guide > strong { font-size: 14px; }
    .rfm-guide-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    .rfm-guide-grid > div { display: grid; align-content: start; gap: 5px; padding: 12px; border: 1px solid #e9e9f3; border-radius: 9px; background: #fff; }
    .rfm-guide-grid b { color: #5146ad; font-size: 12px; }
    .rfm-guide-grid span, .rfm-guide > p { margin: 0; color: #697087; font-size: 12px; line-height: 1.55; }
    .rfm-filter { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; margin: 0; padding: 14px; border: 1px solid #e7e8f0; border-radius: 10px; background: #fcfcfe; }
    .rfm-filter app-form-field { width: min(240px, 100%); }
    .admin-summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .admin-summary-card { display: grid; gap: 8px; min-width: 0; padding: 18px; border: 1px solid #e7e8f0; border-radius: 11px; background: #fff; }
    .admin-summary-card span { color: #697087; font-size: 12px; }
    .admin-summary-card strong { overflow-wrap: anywhere; color: #292a3d; font-size: clamp(20px, 3vw, 26px); }
    .rfm-section h3 { margin: 4px 0 -8px; color: #303144; font-size: 15px; }
    .rfm-section .admin-table-scroll { max-width: 100%; border: 1px solid #e9eaf0; border-radius: 9px; }
    .rfm-pagination { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 12px; padding: 12px 14px; border: 1px solid #e7e8f0; border-radius: 10px; background: #fcfcfe; }
    .rfm-pagination > span { color: #62677b; font-size: 13px; }
    .accounting-note { margin: 0; padding: 12px 14px; border-left: 3px solid #8a7de0; border-radius: 5px; background: #f8f7ff; color: #62677b; font-size: 12px; line-height: 1.55; }
    @media (max-width: 700px) {
      .rfm-section { gap: 15px; padding: 15px; }
      .rfm-guide { padding: 13px; }
      .rfm-guide-grid, .admin-summary-grid { grid-template-columns: minmax(0, 1fr); }
      .rfm-filter { align-items: stretch; }
      .rfm-filter app-form-field, .rfm-filter app-button { width: 100%; }
      .rfm-pagination { justify-content: center; }
      .rfm-pagination > span { order: -1; width: 100%; text-align: center; }
    }
  `],
})
export class CustomerRfmPage implements OnInit {
  protected readonly formatMoney = formatMoney;
  protected readonly asOf = signal(localDate());
  protected readonly page = signal(1);
  protected readonly pageSize = 100;
  protected readonly report = signal<CustomerRfmAnalytics | null>(null);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly segmentRows = signal<Array<{ name: string; customers: number; lifetimeValue: number }>>([]);
  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil((this.report()?.pagination.total ?? 0) / this.pageSize)),
  );
  private readonly api = inject(CustomerAnalyticsApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.report.set(null);
    this.api.getRfm(this.asOf(), this.page(), this.pageSize).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.report.set(result);
        this.segmentRows.set(Object.entries(result.segments)
          .map(([name, value]) => ({ name, ...value }))
          .sort((left, right) => right.customers - left.customers));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Analitik pelanggan gagal dimuat.'));
        this.loading.set(false);
      },
    });
  }

  protected applyFilters(): void {
    this.page.set(1);
    this.load();
  }

  protected changePage(page: number): void {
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
}
