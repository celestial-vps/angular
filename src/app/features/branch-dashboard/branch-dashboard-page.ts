import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { BranchApiService } from '../../core/data-access/branch-api.service';
import { BranchDailyClose, BranchDashboard, StoreBranch } from '../../shared/models/branch.models';
import { UiAdminShell } from '../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../shared/ui/button/ui-button';
import { UiFormField } from '../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../shared/utils/api-error-message';
import { formatMoney } from '../../shared/utils/format-money';

const localDate = (value = new Date()): string => {
  value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
  return value.toISOString().slice(0, 10);
};
const today = localDate();
const monthStart = `${today.slice(0, 7)}-01`;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, FormsModule, UiAdminShell, UiButton, UiFormField],
  selector: 'app-branch-dashboard-page',
  templateUrl: './branch-dashboard-page.html',
  styleUrl: './branch-dashboard-page.scss',
})
export class BranchDashboardPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(BranchApiService);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly dashboard = signal<BranchDashboard | null>(null);
  protected readonly dailyClose = signal<BranchDailyClose | null>(null);
  protected readonly from = signal(monthStart);
  protected readonly to = signal(today);
  protected readonly branchId = signal('');
  protected readonly loading = signal(false);
  protected readonly exporting = signal(false);
  protected readonly preparingPrint = signal(false);
  protected readonly loadingDailyClose = signal(false);
  protected readonly closingDaily = signal(false);
  protected readonly closingNote = signal('');
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    this.api.listAccessible().subscribe({
      next: (branches) => {
        this.branches.set(branches);
        if (!branches.length) {
          this.errorMessage.set('Akun belum ditugaskan ke cabang aktif.');
          return;
        }
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Daftar cabang gagal dimuat.'),
    });
  }

  protected load(): void {
    if (!this.from() || !this.to() || this.from() > this.to()) {
      this.errorMessage.set('Periksa rentang tanggal dashboard.');
      return;
    }
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.getDashboard(this.from(), this.to(), this.branchId() || undefined).subscribe({
      next: (dashboard) => { this.dashboard.set(dashboard); this.loading.set(false); },
      error: (error: unknown) => this.fail(error, 'Dashboard cabang gagal dimuat.'),
    });
  }

  protected exportCsv(): void {
    this.exporting.set(true);
    this.api.exportDashboardCsv(this.from(), this.to(), this.branchId() || undefined).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `dashboard-cabang-${this.from()}-sampai-${this.to()}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: (error: unknown) => {
        this.fail(error, 'Ekspor dashboard cabang gagal. Periksa izin ekspor cabang.');
        this.exporting.set(false);
      },
    });
  }

  protected printPdf(): void {
    const printWindow = window.open('about:blank', '_blank');
    if (!printWindow) {
      this.errorMessage.set('Izinkan pop-up browser untuk membuka laporan cetak.');
      return;
    }
    printWindow.opener = null;
    this.preparingPrint.set(true);
    this.api.getDashboardPrintView(this.from(), this.to(), this.branchId() || undefined).subscribe({
      next: (blob) => {
        void blob.text().then((html) => {
          printWindow.document.open();
          printWindow.document.write(html);
          printWindow.document.close();
          this.preparingPrint.set(false);
        }).catch(() => {
          printWindow.close();
          this.errorMessage.set('Dokumen laporan gagal dibuka.');
          this.preparingPrint.set(false);
        });
      },
      error: (error: unknown) => {
        printWindow.close();
        this.fail(error, 'Ekspor PDF cabang gagal. Periksa izin ekspor cabang.');
        this.preparingPrint.set(false);
      },
    });
  }

  protected loadDailyClose(): void {
    if (!this.branchId()) {
      this.errorMessage.set('Pilih satu cabang sebelum memeriksa tutup operasional.');
      return;
    }
    this.loadingDailyClose.set(true);
    this.dailyClose.set(null);
    this.api.getDailyClose(this.branchId(), this.to()).subscribe({
      next: (preview) => { this.dailyClose.set(preview); this.loadingDailyClose.set(false); },
      error: (error: unknown) => {
        this.fail(error, 'Pemeriksaan tutup operasional gagal.');
        this.loadingDailyClose.set(false);
      },
    });
  }

  protected closeDailyOperations(): void {
    const preview = this.dailyClose();
    if (!preview || !preview.canClose) return;
    this.closingDaily.set(true);
    this.api.closeDailyOperations(preview.branch.id, preview.date, this.closingNote().trim()).subscribe({
      next: (closed) => {
        this.dailyClose.set(closed);
        this.closingDaily.set(false);
        this.successMessage.set(`Operasional ${closed.branch.code} tanggal ${closed.date} berhasil ditutup.`);
      },
      error: (error: unknown) => {
        this.fail(error, 'Tutup operasional gagal. Selesaikan pemeriksaan yang belum terpenuhi.');
        this.closingDaily.set(false);
      },
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
  }
}
