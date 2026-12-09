import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { ReportsApiService } from '../../../../core/data-access/reports-api.service';
import {
  CreateScheduledCustomReport,
  CustomReportFrequency,
  CustomReportType,
  ScheduledCustomReport,
} from '../../domain/models/reports.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

const REPORT_OPTIONS: { value: CustomReportType; label: string }[] = [
  { value: 'sales', label: 'Penjualan' },
  { value: 'purchases', label: 'Pembelian' },
  { value: 'profit_loss', label: 'Laba rugi' },
  { value: 'raw_materials', label: 'Valuasi bahan baku' },
  { value: 'equipment', label: 'Valuasi peralatan' },
];

const WEEKDAYS = [
  { value: 1, label: 'Senin' },
  { value: 2, label: 'Selasa' },
  { value: 3, label: 'Rabu' },
  { value: 4, label: 'Kamis' },
  { value: 5, label: 'Jumat' },
  { value: 6, label: 'Sabtu' },
  { value: 0, label: 'Minggu' },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton, UiFormField],
  selector: 'app-scheduled-reports-page',
  styleUrl: './reports-page.scss',
  templateUrl: './scheduled-reports-page.html',
})
export class ScheduledReportsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly reportsApi = inject(ReportsApiService);
  private readonly router = inject(Router);

  protected readonly reports = signal<ScheduledCustomReport[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly reportOptions = REPORT_OPTIONS;
  protected readonly weekdays = WEEKDAYS;
  protected readonly daysOfMonth = Array.from({ length: 28 }, (_, index) => index + 1);
  protected readonly selectedTypes = signal<CustomReportType[]>(['sales']);
  protected name = '';
  protected recipientEmail = '';
  protected frequency: CustomReportFrequency = 'daily';
  protected sendTime = '08:00';
  protected weekday = 1;
  protected dayOfMonth = 1;

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.reportsApi.listScheduledCustomReports().subscribe({
      next: (result) => {
        this.reports.set(result.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Jadwal laporan gagal dimuat.'));
        this.loading.set(false);
      },
    });
  }

  protected toggleReportType(type: CustomReportType, checked: boolean): void {
    this.selectedTypes.update((current) => {
      if (checked) return current.includes(type) ? current : [...current, type];
      return current.filter((value) => value !== type);
    });
  }

  protected onReportTypeChange(type: CustomReportType, event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.toggleReportType(type, event.target.checked);
    }
  }

  protected formatReportTypes(types: CustomReportType[]): string {
    return types.map((type) => this.reportTypeLabel(type)).join(', ');
  }

  protected create(): void {
    if (!this.selectedTypes().length) {
      this.errorMessage.set('Pilih setidaknya satu jenis laporan.');
      return;
    }
    const [sendHour, sendMinute] = this.sendTime.split(':').map(Number);
    const input: CreateScheduledCustomReport = {
      name: this.name.trim(),
      recipientEmail: this.recipientEmail.trim(),
      reportTypes: this.selectedTypes(),
      frequency: this.frequency,
      sendHour,
      sendMinute,
      timezone: 'Asia/Jakarta',
      ...(this.frequency === 'weekly' ? { weekday: this.weekday } : {}),
      ...(this.frequency === 'monthly' ? { dayOfMonth: this.dayOfMonth } : {}),
    };

    this.saving.set(true);
    this.errorMessage.set('');
    this.reportsApi.createScheduledCustomReport(input).subscribe({
      next: () => {
        this.name = '';
        this.recipientEmail = '';
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Jadwal laporan gagal dibuat.'));
        this.saving.set(false);
      },
    });
  }

  protected deactivate(report: ScheduledCustomReport): void {
    this.reportsApi.deactivateScheduledCustomReport(report.id).subscribe({
      next: () => this.load(),
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Jadwal laporan gagal dinonaktifkan.'));
      },
    });
  }

  protected frequencyLabel(frequency: CustomReportFrequency): string {
    return { daily: 'Harian', weekly: 'Mingguan', monthly: 'Bulanan' }[frequency];
  }

  protected reportTypeLabel(type: CustomReportType): string {
    return REPORT_OPTIONS.find((option) => option.value === type)?.label ?? type;
  }

  protected scheduleDescription(report: ScheduledCustomReport): string {
    const time = `${String(report.sendHour).padStart(2, '0')}:${String(report.sendMinute).padStart(2, '0')}`;
    if (report.frequency === 'weekly') {
      const weekday = WEEKDAYS.find((day) => day.value === report.weekday)?.label ?? 'Mingguan';
      return `${weekday}, ${time} (${report.timezone})`;
    }
    if (report.frequency === 'monthly') return `Tanggal ${report.dayOfMonth}, ${time} (${report.timezone})`;
    return `Setiap hari, ${time} (${report.timezone})`;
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
