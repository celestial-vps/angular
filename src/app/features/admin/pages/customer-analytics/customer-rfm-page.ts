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
      <section class="admin-section">
        <div class="admin-section-heading">
          <div class="section-icon product-section-icon">♙</div>
          <div><h2>RFM dan nilai historis pelanggan</h2>
            <p>Recency, frequency, dan monetary dihitung relatif terhadap pelanggan yang memiliki transaksi.</p></div>
        </div>
        <form class="report-filter" (ngSubmit)="applyFilters()">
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
          <div class="report-filter">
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
