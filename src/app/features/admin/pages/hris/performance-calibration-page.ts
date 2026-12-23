import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import { HrisGovernanceApiService, HrisPerformanceCalibration } from '../../../../core/data-access/hris-governance-api.service';
import { HrisEmployee } from '../../domain/models/hris.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

interface PerformanceCycle { id: string; code: string; name: string; status: string; starts_on?: string; ends_on?: string }

/** Score change of a calibration (calibrated - original), rounded to 2 decimals. */
export function scoreChange(row: Pick<HrisPerformanceCalibration, 'original_score' | 'calibrated_score'>): number {
  return Math.round((Number(row.calibrated_score) - Number(row.original_score)) * 100) / 100;
}

/** Number of calibrations, average change, and how many went up or down. */
export function calibrationSummary(rows: HrisPerformanceCalibration[]): { count: number; averageChange: number; raised: number; lowered: number } {
  const changes = rows.map(scoreChange);
  const total = changes.reduce((sum, change) => sum + change, 0);
  return {
    count: rows.length,
    averageChange: rows.length ? Math.round((total / rows.length) * 100) / 100 : 0,
    raised: changes.filter((change) => change > 0).length,
    lowered: changes.filter((change) => change < 0).length,
  };
}

const validScore = (value: unknown): boolean => value !== '' && value !== null && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 100;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, FormsModule, UiAdminShell],
  selector: 'app-performance-calibration-page',
  template: `
    <app-admin-shell title="Kalibrasi Kinerja" eyebrow="SDM · KINERJA"
      description="Samakan standar penilaian antar-atasan: catat nilai awal, nilai hasil kalibrasi, dan alasannya per siklus kinerja."
      [errorMessage]="errorMessage()" [successMessage]="successMessage()"
      (logout)="logout()" (dismissError)="errorMessage.set('')" (dismissSuccess)="successMessage.set('')">
      <section class="admin-section" aria-label="Siklus kinerja">
        <label class="calibration-field calibration-cycle">Siklus kinerja
          <select name="calibrationCycle" [ngModel]="cycleId()" (ngModelChange)="selectCycle($event)">
            <option value="">Pilih siklus</option>
            @for (cycle of cycles(); track cycle.id) { <option [value]="cycle.id">{{ cycle.name }} ({{ cycle.code }}) · {{ cycle.status }}</option> }
          </select>
        </label>
        @if (cycleId()) {
          <div class="calibration-cards">
            <div class="calibration-card"><span>Karyawan dikalibrasi</span><strong>{{ summary().count }}</strong></div>
            <div class="calibration-card"><span>Rata-rata perubahan</span><strong>{{ summary().averageChange > 0 ? '+' : '' }}{{ summary().averageChange | number: '1.0-2' }}</strong></div>
            <div class="calibration-card up"><span>Nilai naik</span><strong>{{ summary().raised }}</strong></div>
            <div class="calibration-card down"><span>Nilai turun</span><strong>{{ summary().lowered }}</strong></div>
          </div>
        }
      </section>

      @if (cycleId()) {
        <section class="admin-section" aria-label="Catat kalibrasi">
          <h2 class="calibration-title">Catat kalibrasi</h2>
          <div class="calibration-grid">
            <label class="calibration-field">Cari karyawan
              <input name="employeeSearch" [(ngModel)]="employeeSearch" (keydown.enter)="searchEmployees()" placeholder="Nama atau kode" />
            </label>
            <div class="calibration-inline"><button class="table-edit-button" type="button" (click)="searchEmployees()">Cari</button></div>
            <label class="calibration-field">Karyawan
              <select name="calibrationEmployee" [ngModel]="draft.employeeId" (ngModelChange)="selectEmployee($event)">
                <option value="">Pilih karyawan</option>
                @for (employee of employees(); track employee.id) { <option [value]="employee.id">{{ employee.fullName }} · {{ employee.employeeCode }}</option> }
              </select>
            </label>
            <label class="calibration-field">Departemen<input name="calibrationDepartment" [(ngModel)]="draft.department" /></label>
            <label class="calibration-field">Nilai awal (0–100)<input name="originalScore" type="number" min="0" max="100" step="0.01" [(ngModel)]="draft.originalScore" /></label>
            <label class="calibration-field">Nilai kalibrasi (0–100)<input name="calibratedScore" type="number" min="0" max="100" step="0.01" [(ngModel)]="draft.calibratedScore" /></label>
          </div>
          <label class="calibration-field">Alasan kalibrasi<textarea name="calibrationReason" rows="3" [(ngModel)]="draft.reason"></textarea></label>
          <div class="calibration-actions"><button class="admin-primary-button" type="button" [disabled]="saving()" (click)="save()">Simpan kalibrasi</button></div>
        </section>

        <section class="admin-section" aria-label="Riwayat kalibrasi">
          <h2 class="calibration-title">Riwayat kalibrasi</h2>
          @if (loading()) { <div class="admin-empty">Memuat kalibrasi...</div> }
          @else if (!rows().length) { <div class="admin-empty">Belum ada kalibrasi pada siklus ini.</div> }
          @else {
            <div class="admin-table-scroll"><table class="admin-table">
              <thead><tr><th>KARYAWAN</th><th>DEPARTEMEN</th><th>NILAI AWAL</th><th>KALIBRASI</th><th>PERUBAHAN</th><th>ALASAN</th><th>OLEH</th></tr></thead>
              <tbody>
                @for (row of rows(); track row.id) {
                  <tr>
                    <td><strong>{{ row.employee_name }}</strong><small class="calibration-sub">{{ row.employee_code }}</small></td>
                    <td>{{ row.department || '-' }}</td>
                    <td>{{ row.original_score }}</td>
                    <td>{{ row.calibrated_score }}</td>
                    <td [class]="change(row) > 0 ? 'calibration-up' : change(row) < 0 ? 'calibration-down' : ''">{{ change(row) > 0 ? '+' : '' }}{{ change(row) | number: '1.0-2' }}</td>
                    <td class="calibration-wrap">{{ row.reason }}</td>
                    <td>{{ row.calibrated_by_name || '-' }}<small class="calibration-sub">{{ row.created_at | date: 'dd MMM yyyy' }}</small></td>
                  </tr>
                }
              </tbody>
            </table></div>
          }
        </section>
      }
    </app-admin-shell>
  `,
  styles: `
    .calibration-title { margin: 0 0 12px; font-size: 16px; }
    .calibration-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 12px; }
    .calibration-field { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: #536079; }
    .calibration-field input, .calibration-field select, .calibration-field textarea { min-height: 36px; padding: 6px 8px; border: 1px solid #d7deea; border-radius: 6px; font: inherit; }
    .calibration-cycle select { min-width: 280px; }
    .calibration-inline { display: flex; align-items: end; }
    .calibration-actions { margin-top: 10px; }
    .calibration-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-top: 14px; }
    .calibration-card { padding: 12px 14px; border: 1px solid #e3e8f2; border-radius: 12px; background: #fff; }
    .calibration-card span { display: block; font-size: 12px; color: #6b768c; }
    .calibration-card strong { font-size: 18px; }
    .calibration-card.up strong, .calibration-up { color: #027a48; }
    .calibration-card.down strong, .calibration-down { color: #b42318; }
    .calibration-sub { display: block; font-size: 12px; color: #6b768c; }
    .calibration-wrap { max-width: 320px; white-space: normal; }
  `,
})
export class PerformanceCalibrationPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly governance = inject(HrisGovernanceApiService);
  private readonly hris = inject(HrisApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly cycles = signal<PerformanceCycle[]>([]);
  protected readonly cycleId = signal('');
  protected readonly rows = signal<HrisPerformanceCalibration[]>([]);
  protected readonly employees = signal<HrisEmployee[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly summary = computed(() => calibrationSummary(this.rows()));
  protected employeeSearch = '';
  protected draft = { employeeId: '', department: '', originalScore: '' as number | string, calibratedScore: '' as number | string, reason: '' };

  ngOnInit(): void {
    this.governance.performanceCycles().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (cycles) => {
        const list = cycles as unknown as PerformanceCycle[];
        this.cycles.set(list);
        const current = list.find((cycle) => cycle.status === 'calibration') ?? list[0];
        if (current) this.selectCycle(current.id);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Siklus kinerja tidak dapat dimuat.')),
    });
    this.searchEmployees();
  }

  protected selectCycle(id: string): void {
    this.cycleId.set(id);
    if (id) this.load();
    else this.rows.set([]);
  }

  protected load(): void {
    this.loading.set(true);
    this.governance.calibrations(this.cycleId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => { this.rows.set(rows); this.loading.set(false); },
      error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, 'Riwayat kalibrasi tidak dapat dimuat.')); },
    });
  }

  protected searchEmployees(): void {
    this.hris.getEmployees({ limit: 50, status: 'active', search: this.employeeSearch.trim() || undefined }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => this.employees.set(page.data),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Daftar karyawan tidak dapat dimuat.')),
    });
  }

  protected selectEmployee(id: string): void {
    const employee = this.employees().find((item) => item.id === id);
    this.draft = { ...this.draft, employeeId: id, department: employee?.department ?? this.draft.department };
  }

  protected save(): void {
    const draft = this.draft;
    if (!draft.employeeId) { this.errorMessage.set('Pilih karyawan yang dikalibrasi.'); return; }
    if (!validScore(draft.originalScore) || !validScore(draft.calibratedScore)) { this.errorMessage.set('Nilai awal dan nilai kalibrasi harus antara 0 dan 100.'); return; }
    if (draft.reason.trim().length < 3) { this.errorMessage.set('Tuliskan alasan kalibrasi (minimal 3 karakter).'); return; }
    this.saving.set(true);
    this.governance.createCalibration({
      cycleId: this.cycleId(), employeeId: draft.employeeId, department: draft.department.trim() || null,
      originalScore: Number(draft.originalScore), calibratedScore: Number(draft.calibratedScore), reason: draft.reason.trim(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Kalibrasi disimpan.');
        this.draft = { employeeId: '', department: '', originalScore: '', calibratedScore: '', reason: '' };
        this.load();
      },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, 'Kalibrasi tidak dapat disimpan.')); },
    });
  }

  protected change(row: HrisPerformanceCalibration): number { return scoreChange(row); }
  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
}
