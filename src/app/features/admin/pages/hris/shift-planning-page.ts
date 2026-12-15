import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BranchApiService } from '../../../../core/data-access/branch-api.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import { HrWorkforcePlanningApiService, MyShift, OvertimeBudgetRow, RecurringRosterResult, ShiftRequirement, ShiftSwapOption, ShiftSwapRequest, WorkforceCoverageRow, WorkforceScheduleRow } from '../../../../core/data-access/hr-workforce-planning-api.service';
import { StoreBranch } from '../../../../shared/models/branch.models';
import { HrisEmployee, HrisShift } from '../../domain/models/hris.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

const dateToday = () => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 10); };
const monthStart = () => `${dateToday().slice(0, 7)}-01`;

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, imports: [DatePipe, DecimalPipe, FormsModule, UiAdminShell], selector: 'app-shift-planning-page', templateUrl: './shift-planning-page.html', styleUrl: './shift-planning-page.scss' })
export class ShiftPlanningPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly branchesApi = inject(BranchApiService);
  private readonly hrisApi = inject(HrisApiService);
  private readonly api = inject(HrWorkforcePlanningApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly employees = signal<HrisEmployee[]>([]);
  protected readonly shifts = signal<HrisShift[]>([]);
  protected readonly schedule = signal<WorkforceScheduleRow[]>([]);
  protected readonly coverage = signal<WorkforceCoverageRow[]>([]);
  protected readonly requirements = signal<ShiftRequirement[]>([]);
  protected readonly swaps = signal<ShiftSwapRequest[]>([]);
  protected readonly overtime = signal<OvertimeBudgetRow[]>([]);
  protected readonly branchId = signal('');
  protected readonly from = signal(dateToday());
  protected readonly to = signal(dateToday());
  protected readonly requirementDraft = signal({ shiftId: '', dayOfWeek: 1, requiredCount: 2 });
  protected readonly assignmentDraft = signal({ employeeId: '', shiftId: '', workDate: dateToday(), notes: '' });
  protected readonly overtimeDraft = signal({ month: monthStart(), hoursBudget: 0, amountBudget: 0 });
  protected readonly rosterDraft = signal({ startDate: dateToday(), weeks: 4, minimumStaffPerShift: 1 });
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly days = [{ value: 0, label: 'Minggu' }, { value: 1, label: 'Senin' }, { value: 2, label: 'Selasa' }, { value: 3, label: 'Rabu' }, { value: 4, label: 'Kamis' }, { value: 5, label: 'Jumat' }, { value: 6, label: 'Sabtu' }];

  ngOnInit(): void {
    this.branchesApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => { const active = rows.filter((row) => row.active); this.branches.set(active); this.branchId.set(active[0]?.id ?? ''); this.load(); }, error: (error: unknown) => this.fail(error, 'Cabang tidak dapat dimuat.') });
    this.hrisApi.getEmployees({ page: 1, limit: 100, status: 'active' }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (page) => this.employees.set(page.data), error: (error: unknown) => this.fail(error, 'Karyawan tidak dapat dimuat.') });
    this.hrisApi.getShifts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => { this.shifts.set(rows); if (rows.length) { this.requirementDraft.update((draft) => ({ ...draft, shiftId: rows[0].id })); this.assignmentDraft.update((draft) => ({ ...draft, shiftId: rows[0].id })); } }, error: (error: unknown) => this.fail(error, 'Template shift tidak dapat dimuat.') });
    this.api.getSwapRequests().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => this.swaps.set(rows), error: (error: unknown) => this.fail(error, 'Permintaan tukar shift tidak dapat dimuat.') });
  }
  protected load(): void {
    if (!this.branchId() || this.from() > this.to()) { this.errorMessage.set('Pilih cabang dan rentang tanggal yang valid.'); return; }
    const branchId = this.branchId(), from = this.from(), to = this.to();
    this.api.getSchedule(from, to, branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => this.schedule.set(rows), error: (error: unknown) => this.fail(error, 'Jadwal tidak dapat dimuat.') });
    this.api.getCoverage(from, to, branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => this.coverage.set(rows), error: (error: unknown) => this.fail(error, 'Coverage cabang tidak dapat dimuat.') });
    this.api.getRequirements(branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => this.requirements.set(rows), error: (error: unknown) => this.fail(error, 'Kebutuhan staf tidak dapat dimuat.') });
    this.api.getOvertimeBudgets(this.overtimeDraft().month, branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => this.overtime.set(rows), error: (error: unknown) => this.fail(error, 'Anggaran lembur tidak dapat dimuat.') });
  }
  protected updateRequirement<K extends keyof ReturnType<typeof this.requirementDraft>>(key: K, value: ReturnType<typeof this.requirementDraft>[K]): void { this.requirementDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected updateAssignment<K extends keyof ReturnType<typeof this.assignmentDraft>>(key: K, value: ReturnType<typeof this.assignmentDraft>[K]): void { this.assignmentDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected updateOvertime<K extends keyof ReturnType<typeof this.overtimeDraft>>(key: K, value: ReturnType<typeof this.overtimeDraft>[K]): void { this.overtimeDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected updateRoster<K extends keyof ReturnType<typeof this.rosterDraft>>(key: K, value: ReturnType<typeof this.rosterDraft>[K]): void { this.rosterDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected saveRequirement(): void { this.saving.set(true); this.api.setRequirement({ branchId: this.branchId(), ...this.requirementDraft() }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => { this.saving.set(false); this.successMessage.set('Kebutuhan staf shift tersimpan.'); this.load(); }, error: (error: unknown) => this.fail(error, 'Kebutuhan staf tidak dapat disimpan.') }); }
  protected saveAssignment(): void { this.saving.set(true); this.api.assign({ ...this.assignmentDraft(), branchId: this.branchId() }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => { this.saving.set(false); this.successMessage.set('Jadwal shift tersimpan.'); this.load(); }, error: (error: unknown) => this.fail(error, 'Jadwal shift tidak dapat disimpan.') }); }
  protected generateRoster(): void { if (!this.branchId()) { this.errorMessage.set('Pilih cabang sebelum membuat roster.'); return; } this.saving.set(true); this.api.generateRecurringRoster({ branchId: this.branchId(), ...this.rosterDraft() }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (result: RecurringRosterResult) => { this.saving.set(false); this.from.set(result.startDate); this.to.set(result.endDate); this.successMessage.set(`Roster ${result.startDate}–${result.endDate}: ${result.scheduledCount} jadwal baru, ${result.preservedExistingCount} jadwal lama dipertahankan. Kebutuhan minimum ${result.minimumStaffPerShift} orang/shift disiapkan (${result.staffingRequirementsCreated} aturan baru).`); this.load(); }, error: (error: unknown) => this.fail(error, 'Roster berulang tidak dapat dibuat.') }); }
  protected saveOvertimeBudget(): void { this.saving.set(true); this.api.setOvertimeBudget({ ...this.overtimeDraft(), branchId: this.branchId() }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => { this.saving.set(false); this.successMessage.set('Anggaran lembur tersimpan.'); this.load(); }, error: (error: unknown) => this.fail(error, 'Anggaran lembur tidak dapat disimpan.') }); }
  protected decideSwap(request: ShiftSwapRequest, decision: 'approved' | 'rejected'): void { this.saving.set(true); this.api.decideSwap(request.id, decision).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => { this.saving.set(false); this.successMessage.set(`Permintaan ${decision === 'approved' ? 'disetujui' : 'ditolak'}.`); this.api.getSwapRequests().subscribe((rows) => this.swaps.set(rows)); this.load(); }, error: (error: unknown) => this.fail(error, 'Keputusan permintaan gagal disimpan.') }); }
  protected fail(error: unknown, fallback: string): void { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, fallback)); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
}

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, imports: [DatePipe, FormsModule, UiAdminShell], selector: 'app-my-shift-swaps-page', templateUrl: './my-shift-swaps-page.html', styleUrl: './shift-planning-page.scss' })
export class MyShiftSwapsPage implements OnInit {
  private readonly api = inject(HrWorkforcePlanningApiService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly from = signal(dateToday());
  protected readonly to = signal(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  protected readonly shifts = signal<MyShift[]>([]);
  protected readonly options = signal<ShiftSwapOption[]>([]);
  protected readonly requests = signal<ShiftSwapRequest[]>([]);
  protected readonly approvals = signal<ShiftSwapRequest[]>([]);
  protected readonly selection = signal('');
  protected readonly reason = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  ngOnInit(): void { this.load(); }
  protected load(): void {
    this.api.getMySchedule(this.from(), this.to()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => this.shifts.set(rows), error: (error: unknown) => this.fail(error) });
    this.api.getSwapOptions(this.from(), this.to()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => this.options.set(rows), error: (error: unknown) => this.fail(error) });
    this.api.getMySwapRequests().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => this.requests.set(rows), error: (error: unknown) => this.fail(error) });
    this.api.getSwapRequests().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (rows) => this.approvals.set(rows.filter((row) => row.status === 'pending')), error: (error: unknown) => this.fail(error) });
  }
  protected requestSwap(): void {
    const option = this.options().find((row) => `${row.requesterAssignmentId}:${row.targetAssignmentId}` === this.selection());
    if (!option || !this.reason().trim()) { this.error.set('Pilih jadwal yang akan ditukar dan tulis alasan.'); return; }
    this.saving.set(true);
    this.api.requestSwap(option.requesterAssignmentId, option.targetAssignmentId, this.reason().trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.message.set('Permintaan dikirim untuk persetujuan atasan.'); this.reason.set(''); this.selection.set(''); this.load(); },
      error: (error: unknown) => this.fail(error),
    });
  }
  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected decide(request: ShiftSwapRequest, decision: 'approved' | 'rejected'): void {
    this.saving.set(true);
    this.api.decideSwap(request.id, decision).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.message.set(`Permintaan ${decision === 'approved' ? 'disetujui' : 'ditolak'}.`); this.load(); },
      error: (error: unknown) => this.fail(error),
    });
  }
  private fail(error: unknown): void { this.saving.set(false); this.error.set(apiErrorMessage(error, 'Jadwal atau permintaan tukar shift tidak dapat dimuat.')); }
}
