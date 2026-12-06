import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import {
  HrisAttendance,
  HrisApproval,
  HrisAuditLog,
  HrisCandidate,
  HrisDevelopmentPlan,
  HrisEmployeeAssignment,
  HrisEmployeeDocument,
  HrisEmployee,
  HrisExpenseClaim,
  HrisJobOpening,
  HrisKpiMetric,
  HrisKpiReview,
  HrisKpiTemplate,
  HrisLeaveBalance,
  HrisLifecycleTask,
  HrisLeavePolicy,
  HrisLeaveRequest,
  HrisOvertimeRequest,
  HrisPayrollLine,
  HrisPayrollComponent,
  HrisPayrollRules,
  HrisPayrollRun,
  HrisPayrollTaxReportRow,
  HrisOrgStructure,
  HrisReportSummary,
  HrisShift,
  HrisTrainingEnrollment,
  HrisTrainingProgram,
} from '../../domain/models/hris.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

type HrisSection = 'employees' | 'attendance' | 'shifts' | 'leave' | 'overtime' | 'payroll' | 'kpi' | 'payslips'
  | 'recruitment' | 'lifecycle' | 'documents' | 'training' | 'reports' | 'approvals' | 'audit'
  | 'organization' | 'claims' | 'balances' | 'development';

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const thisMonth = (): string => `${today().slice(0, 7)}-01`;
const nextMonth = (date = today()): string => {
  const [year, month] = date.slice(0, 7).split('-').map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
};

const sectionTitles: Record<HrisSection, string> = {
  employees: 'Data Karyawan',
  attendance: 'Absensi Karyawan',
  shifts: 'Shift & Jadwal Kerja',
  leave: 'Cuti Karyawan',
  overtime: 'Lembur',
  payroll: 'Payroll & Potongan',
  kpi: 'KPI & Penilaian',
  payslips: 'Slip Gaji Saya',
  recruitment: 'Rekrutmen',
  lifecycle: 'Onboarding & Offboarding',
  documents: 'Dokumen Karyawan',
  training: 'Pelatihan & Pengembangan',
  reports: 'Laporan HR',
  approvals: 'Persetujuan',
  audit: 'Audit HR',
  organization: 'Struktur Organisasi',
  claims: 'Klaim & Reimbursement',
  balances: 'Saldo Cuti & Kalender',
  development: 'Pengembangan Karier',
};

const defaultPtkp = {
  TK0: 54000000, TK1: 58500000, TK2: 63000000, TK3: 67500000,
  K0: 58500000, K1: 63000000, K2: 67500000, K3: 72000000,
};
const defaultBrackets = [
  { upTo: 60000000, rate: 0.05 },
  { upTo: 250000000, rate: 0.15 },
  { upTo: 500000000, rate: 0.25 },
  { upTo: 5000000000, rate: 0.3 },
  { upTo: null, rate: 0.35 },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton, UiFormField],
  selector: 'app-hris-page',
  styleUrl: './hris-page.scss',
  templateUrl: './hris-page.html',
})
export class HrisPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  private readonly api = inject(HrisApiService);

  protected readonly isAdmin = computed(() => this.auth.user()?.role === 'admin');
  protected readonly section = signal<HrisSection>('attendance');
  protected readonly title = computed(() => sectionTitles[this.section()]);
  protected readonly description = computed(() => this.isAdmin()
    ? 'Kelola data karyawan, kehadiran, kebijakan, payroll, dan evaluasi secara terkontrol.'
    : 'Kelola kehadiran, permohonan cuti/lembur, slip gaji, dan hasil evaluasi Anda.');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly employees = signal<HrisEmployee[]>([]);
  protected readonly shifts = signal<HrisShift[]>([]);
  protected readonly attendance = signal<HrisAttendance[]>([]);
  protected readonly leavePolicies = signal<HrisLeavePolicy[]>([]);
  protected readonly leaveRequests = signal<HrisLeaveRequest[]>([]);
  protected readonly overtimeRequests = signal<HrisOvertimeRequest[]>([]);
  protected readonly payrollRules = signal<HrisPayrollRules[]>([]);
  protected readonly payrollRuns = signal<HrisPayrollRun[]>([]);
  protected readonly payrollLines = signal<HrisPayrollLine[]>([]);
  protected readonly selectedPayrollRun = signal('');
  protected readonly payslips = signal<HrisPayrollLine[]>([]);
  protected readonly kpiReviews = signal<HrisKpiReview[]>([]);
  protected readonly jobOpenings = signal<HrisJobOpening[]>([]);
  protected readonly candidates = signal<HrisCandidate[]>([]);
  protected readonly lifecycleTasks = signal<HrisLifecycleTask[]>([]);
  protected readonly employeeDocuments = signal<HrisEmployeeDocument[]>([]);
  protected readonly trainingPrograms = signal<HrisTrainingProgram[]>([]);
  protected readonly trainingEnrollments = signal<HrisTrainingEnrollment[]>([]);
  protected readonly reports = signal<HrisReportSummary | null>(null);
  protected readonly approvals = signal<HrisApproval[]>([]);
  protected readonly auditLogs = signal<HrisAuditLog[]>([]);
  protected readonly orgStructure = signal<HrisOrgStructure | null>(null);
  protected readonly leaveBalances = signal<HrisLeaveBalance[]>([]);
  protected readonly leaveCalendar = signal<HrisLeaveRequest[]>([]);
  protected readonly expenseClaims = signal<HrisExpenseClaim[]>([]);
  protected readonly kpiTemplates = signal<HrisKpiTemplate[]>([]);
  protected readonly developmentPlans = signal<HrisDevelopmentPlan[]>([]);
  protected readonly payrollComponents = signal<HrisPayrollComponent[]>([]);
  protected readonly payrollTaxReport = signal<HrisPayrollTaxReportRow[]>([]);
  protected readonly attendanceBusy = signal(false);
  protected readonly payrollMonth = signal(thisMonth());
  protected readonly jobOpeningDraft = signal({
    title: '', department: '', employmentType: 'permanent' as HrisEmployee['employmentType'],
    description: '', openingDate: today(), closingDate: '',
  });
  protected readonly candidateDraft = signal({
    openingId: '', fullName: '', email: '', phone: '', source: '', notes: '',
  });
  protected readonly lifecycleDraft = signal({
    employeeId: '', lifecycleType: 'onboarding' as HrisLifecycleTask['lifecycleType'],
    taskName: '', dueDate: '', notes: '',
  });
  protected readonly documentDraft = signal({
    employeeId: '', category: '', title: '', issueDate: '', expiryDate: '',
  });
  protected readonly documentFile = signal<File | null>(null);
  protected readonly trainingProgramDraft = signal({
    title: '', description: '', provider: '', startDate: today(), endDate: '', mandatory: false,
  });
  protected readonly trainingEnrollmentDraft = signal({ programId: '', employeeId: '', notes: '' });
  protected readonly leaveYear = signal(new Date().getFullYear());
  protected readonly calendarFrom = signal(`${today().slice(0, 7)}-01`);
  protected readonly calendarTo = signal(today());
  protected readonly selectedKpiTemplate = signal('');
  protected readonly orgUnitDraft = signal({ code: '', name: '', parentId: '', managerEmployeeId: '' });
  protected readonly positionDraft = signal({ code: '', title: '', grade: '', description: '' });
  protected readonly employeeAssignmentDraft = signal({
    employeeId: '', orgUnitId: '', positionId: '', managerEmployeeId: '', effectiveFrom: today(),
  });
  protected readonly expenseClaimDraft = signal({
    category: '', amount: '', expenseDate: today(), description: '', receiptStorageKey: '',
  });
  protected readonly kpiTemplateDraft = signal({
    name: '', department: '', jobTitle: '', metricsJson: JSON.stringify([
      { name: 'Kehadiran', target: 100, weight: 30 },
      { name: 'Target kerja', target: 100, weight: 70 },
    ], null, 2),
  });
  protected readonly developmentPlanDraft = signal({
    employeeId: '', title: '', objective: '', action: '', dueDate: '', managerNote: '',
  });
  protected readonly payrollComponentDraft = signal({
    employeeId: '', name: '', componentType: 'earning' as HrisPayrollComponent['componentType'],
    amount: '', taxable: true, includedInBpjsBase: false, effectiveFrom: nextMonth(), effectiveTo: '',
  });
  protected readonly payoutDraft = signal({ employeeId: '', bankName: '', accountHolder: '', accountNumber: '' });

  protected readonly employeeDraft = signal({
    userId: '',
    employeeCode: '',
    fullName: '',
    email: '',
    phone: '',
    department: '',
    jobTitle: '',
    employmentType: 'permanent' as HrisEmployee['employmentType'],
    hireDate: today(),
    monthlyBaseSalary: '',
    monthlyFixedAllowance: '0',
    taxStatus: 'TK0' as HrisEmployee['taxStatus'],
    bpjsHealthMember: true,
    bpjsEmploymentMember: true,
    bpjsWorkRiskClass: 1,
    annualLeaveDays: 12,
  });
  protected readonly shiftDraft = signal({
    name: '',
    startTime: '09:00',
    endTime: '18:00',
    breakMinutes: 60,
    graceMinutes: 10,
  });
  protected readonly assignmentDraft = signal({ employeeId: '', shiftId: '', workDate: today() });
  protected readonly leavePolicyDraft = signal({
    code: '', name: '', annualQuotaDays: 12, paid: true, active: true,
  });
  protected readonly leaveDraft = signal({
    policyId: '', startDate: today(), endDate: today(), requestedDays: 1, reason: '',
  });
  protected readonly overtimeDraft = signal({
    workDate: today(), hours: 1, multiplier: 1.5, reason: '',
  });
  protected readonly correctionDraft = signal({
    employeeId: '', attendanceDate: today(), status: 'absent' as HrisAttendance['status'], correctionNote: '',
  });
  protected readonly rulesDraft = signal({
    effectiveFrom: nextMonth(),
    effectiveTo: '',
    bpjsHealthEmployeeRate: '0.01',
    bpjsHealthEmployerRate: '0.04',
    bpjsHealthWageCap: '12000000',
    bpjsJhtEmployeeRate: '0.02',
    bpjsJhtEmployerRate: '0.037',
    bpjsJpEmployeeRate: '0.01',
    bpjsJpEmployerRate: '0.02',
    bpjsJpWageCap: '10547400',
    bpjsJkkEmployerRate: '0.0024',
    bpjsJkmEmployerRate: '0.003',
    pph21PtkpJson: JSON.stringify(defaultPtkp, null, 2),
    pph21BracketsJson: JSON.stringify(defaultBrackets, null, 2),
  });
  protected readonly kpiDraft = signal({
    employeeId: '', periodStart: today().slice(0, 7) + '-01', periodEnd: today(),
    managerComment: '', metricsJson: JSON.stringify([
      { name: 'Kehadiran', target: 100, actual: 100, weight: 30 },
      { name: 'Target kerja', target: 100, actual: 100, weight: 70 },
    ], null, 2),
  });

  protected readonly adminSections: Array<{ id: HrisSection; label: string }> = [
    { id: 'employees', label: 'Karyawan' },
    { id: 'attendance', label: 'Absensi' },
    { id: 'shifts', label: 'Shift Kerja' },
    { id: 'leave', label: 'Cuti' },
    { id: 'overtime', label: 'Lembur' },
    { id: 'payroll', label: 'Payroll' },
    { id: 'kpi', label: 'KPI' },
    { id: 'recruitment', label: 'Rekrutmen' },
    { id: 'lifecycle', label: 'Onboarding/Offboarding' },
    { id: 'documents', label: 'Dokumen' },
    { id: 'training', label: 'Pelatihan' },
    { id: 'reports', label: 'Laporan HR' },
    { id: 'approvals', label: 'Persetujuan' },
    { id: 'audit', label: 'Audit' },
    { id: 'organization', label: 'Organisasi' },
    { id: 'claims', label: 'Reimbursement' },
    { id: 'balances', label: 'Saldo Cuti' },
    { id: 'development', label: 'Pengembangan' },
  ];
  protected readonly selfSections: Array<{ id: HrisSection; label: string }> = [
    { id: 'attendance', label: 'Absensi Saya' },
    { id: 'leave', label: 'Cuti Saya' },
    { id: 'overtime', label: 'Lembur Saya' },
    { id: 'payslips', label: 'Slip Gaji' },
    { id: 'kpi', label: 'KPI Saya' },
    { id: 'balances', label: 'Saldo Cuti' },
    { id: 'claims', label: 'Klaim Saya' },
    { id: 'development', label: 'Pengembangan Saya' },
  ];
  protected readonly money = formatMoney;
  protected reportCounts(values: Record<string, number> | undefined): Array<[string, number]> {
    return Object.entries(values ?? {});
  }

  ngOnInit(): void {
    const requested = this.route.snapshot.paramMap.get('section') as HrisSection | null;
    const available = this.isAdmin() ? this.adminSections : this.selfSections;
    this.section.set(available.some((entry) => entry.id === requested) ? requested! : available[0].id);
    if (this.isAdmin()) this.loadReferences();
    this.load();
  }

  protected navigate(section: HrisSection): void {
    this.section.set(section);
    void this.router.navigate([this.isAdmin() ? '/admin/hris' : '/my-hr', section]);
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    const mine = !this.isAdmin();
    const complete = (): void => this.loading.set(false);
    const fail = (error: unknown): void => {
      complete();
      this.fail(error, 'Data HRIS gagal dimuat.');
    };

    switch (this.section()) {
      case 'employees':
        this.api.getEmployees({ page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.employees.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'attendance':
        this.api.getAttendance(mine, { page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.attendance.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'shifts':
        this.api.getShifts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.shifts.set(result); complete(); },
          error: fail,
        });
        break;
      case 'leave':
        this.api.getLeavePolicies(mine).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (policies) => this.leavePolicies.set(policies),
          error: fail,
        });
        this.api.getLeaveRequests(mine, { page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.leaveRequests.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'overtime':
        this.api.getOvertimeRequests(mine, { page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.overtimeRequests.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'payroll':
        if (mine) {
          this.api.getMyPayslips({ page: 1, limit: 24 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (result) => { this.payslips.set(result.data); complete(); },
            error: fail,
          });
        } else {
          this.api.getPayrollComponents({ page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (result) => this.payrollComponents.set(result.data),
            error: fail,
          });
          this.api.getPayrollTaxReport(this.leaveYear()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (result) => this.payrollTaxReport.set(result),
            error: fail,
          });
          this.api.getPayrollRules().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (rules) => {
              this.payrollRules.set(rules);
              const latest = rules[0];
              if (latest) {
                const draft = this.rulesDraft();
                const effectiveFrom = latest.effectiveFrom >= draft.effectiveFrom
                  ? nextMonth(latest.effectiveFrom)
                  : draft.effectiveFrom;
                this.rulesDraft.set({
                  effectiveFrom,
                  effectiveTo: '',
                  bpjsHealthEmployeeRate: String(latest.bpjsHealthEmployeeRate),
                  bpjsHealthEmployerRate: String(latest.bpjsHealthEmployerRate),
                  bpjsHealthWageCap: String(latest.bpjsHealthWageCap),
                  bpjsJhtEmployeeRate: String(latest.bpjsJhtEmployeeRate),
                  bpjsJhtEmployerRate: String(latest.bpjsJhtEmployerRate),
                  bpjsJpEmployeeRate: String(latest.bpjsJpEmployeeRate),
                  bpjsJpEmployerRate: String(latest.bpjsJpEmployerRate),
                  bpjsJpWageCap: String(latest.bpjsJpWageCap),
                  bpjsJkkEmployerRate: String(latest.bpjsJkkEmployerRate),
                  bpjsJkmEmployerRate: String(latest.bpjsJkmEmployerRate),
                  pph21PtkpJson: JSON.stringify(latest.pph21PtkpByStatus, null, 2),
                  pph21BracketsJson: JSON.stringify(latest.pph21Brackets, null, 2),
                });
              }
              complete();
            },
            error: fail,
          });
          this.api.getPayrollRuns({ page: 1, limit: 24 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (result) => { this.payrollRuns.set(result.data); complete(); },
            error: fail,
          });
        }
        break;
      case 'payslips':
        this.api.getMyPayslips({ page: 1, limit: 24 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.payslips.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'kpi':
        this.api.getKpiReviews(mine, { page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.kpiReviews.set(result.data); complete(); },
          error: fail,
        });
        if (!mine) this.api.getKpiTemplates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => this.kpiTemplates.set(result),
          error: fail,
        });
        break;
      case 'recruitment':
        this.api.getJobOpenings({ page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.jobOpenings.set(result.data); complete(); },
          error: fail,
        });
        this.api.getCandidates({ page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.candidates.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'lifecycle':
        this.api.getLifecycleTasks({ page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.lifecycleTasks.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'documents':
        this.api.getEmployeeDocuments({ page: 1, limit: 100, status: 'active' }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.employeeDocuments.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'training':
        this.api.getTrainingPrograms({ page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.trainingPrograms.set(result.data); complete(); },
          error: fail,
        });
        this.api.getTrainingEnrollments({ page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.trainingEnrollments.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'reports':
        this.api.getReports().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.reports.set(result); complete(); },
          error: fail,
        });
        break;
      case 'approvals':
        this.api.getApprovals().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.approvals.set(result); complete(); },
          error: fail,
        });
        break;
      case 'audit':
        this.api.getHrisAuditLogs({ page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.auditLogs.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'organization':
        this.api.getOrgStructure().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.orgStructure.set(result); complete(); },
          error: fail,
        });
        break;
      case 'claims':
        this.api.getExpenseClaims(mine, { page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.expenseClaims.set(result.data); complete(); },
          error: fail,
        });
        break;
      case 'balances':
        this.api.getLeaveBalances(this.leaveYear(), mine).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.leaveBalances.set(result); complete(); },
          error: fail,
        });
        if (!mine) this.api.getLeaveCalendar(this.calendarFrom(), this.calendarTo()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => this.leaveCalendar.set(result),
          error: fail,
        });
        break;
      case 'development':
        this.api.getDevelopmentPlans(mine, { page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.developmentPlans.set(result.data); complete(); },
          error: fail,
        });
        if (!mine) this.api.getKpiTemplates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => this.kpiTemplates.set(result),
          error: fail,
        });
        break;
    }
  }

  protected createEmployee(): void {
    const draft = this.employeeDraft();
    this.save(this.api.createEmployee({
      ...draft,
      userId: draft.userId || null,
      email: draft.email || null,
      phone: draft.phone || null,
    }), 'Data karyawan berhasil disimpan.', () => this.load());
  }

  protected createShift(): void {
    this.save(this.api.createShift(this.shiftDraft()), 'Shift berhasil dibuat.', () => {
      this.load();
      this.loadReferences();
    });
  }

  protected assignShift(): void {
    this.save(this.api.assignShift(this.assignmentDraft()), 'Jadwal shift berhasil disimpan.');
  }

  protected createLeavePolicy(): void {
    this.save(this.api.createLeavePolicy(this.leavePolicyDraft()), 'Kebijakan cuti berhasil disimpan.', () => this.load());
  }

  protected requestLeave(): void {
    this.save(this.api.createLeaveRequest(this.leaveDraft()), 'Permohonan cuti berhasil dikirim.', () => this.load());
  }

  protected decideLeave(request: HrisLeaveRequest, decision: 'approved' | 'rejected'): void {
    this.save(this.api.decideLeaveRequest(request.id, decision), 'Keputusan cuti berhasil disimpan.', () => this.load());
  }

  protected requestOvertime(): void {
    this.save(this.api.createOvertimeRequest(this.overtimeDraft()), 'Permohonan lembur berhasil dikirim.', () => this.load());
  }

  protected decideOvertime(request: HrisOvertimeRequest, decision: 'approved' | 'rejected'): void {
    this.save(this.api.decideOvertimeRequest(request.id, decision), 'Keputusan lembur berhasil disimpan.', () => this.load());
  }

  protected adjustAttendance(): void {
    const draft = this.correctionDraft();
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.adjustAttendance({
      ...draft,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.successMessage.set('Koreksi absensi berhasil disimpan.'); this.load(); },
      error: (error: unknown) => this.fail(error, 'Koreksi absensi gagal disimpan.'),
    });
  }

  protected markAttendance(action: 'check-in' | 'check-out'): void {
    this.attendanceBusy.set(true);
    this.errorMessage.set('');
    const request = action === 'check-in' ? this.api.checkIn() : this.api.checkOut();
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.attendanceBusy.set(false);
        this.successMessage.set(action === 'check-in' ? 'Absensi masuk tercatat.' : 'Absensi pulang tercatat.');
        this.load();
      },
      error: (error: unknown) => {
        this.attendanceBusy.set(false);
        this.fail(error, 'Absensi gagal dicatat.');
      },
    });
  }

  protected savePayrollRules(): void {
    const draft = this.rulesDraft();
    try {
      const input = {
        effectiveFrom: draft.effectiveFrom,
        effectiveTo: draft.effectiveTo || null,
        bpjsHealthEmployeeRate: Number(draft.bpjsHealthEmployeeRate),
        bpjsHealthEmployerRate: Number(draft.bpjsHealthEmployerRate),
        bpjsHealthWageCap: Number(draft.bpjsHealthWageCap),
        bpjsJhtEmployeeRate: Number(draft.bpjsJhtEmployeeRate),
        bpjsJhtEmployerRate: Number(draft.bpjsJhtEmployerRate),
        bpjsJpEmployeeRate: Number(draft.bpjsJpEmployeeRate),
        bpjsJpEmployerRate: Number(draft.bpjsJpEmployerRate),
        bpjsJpWageCap: Number(draft.bpjsJpWageCap),
        bpjsJkkEmployerRate: Number(draft.bpjsJkkEmployerRate),
        bpjsJkmEmployerRate: Number(draft.bpjsJkmEmployerRate),
        pph21PtkpByStatus: JSON.parse(draft.pph21PtkpJson),
        pph21Brackets: JSON.parse(draft.pph21BracketsJson),
      };
      this.save(this.api.createPayrollRules(input), 'Aturan payroll berhasil disimpan.', () => this.load());
    } catch (error) {
      this.fail(error, 'JSON PTKP atau lapisan PPh 21 tidak valid.');
    }
  }

  protected createPayrollRun(): void {
    this.save(this.api.createPayrollRun(this.payrollMonth()), 'Draft payroll berhasil dibuat.', () => this.load());
  }

  protected openPayrollRun(run: HrisPayrollRun): void {
    this.selectedPayrollRun.set(run.id);
    this.api.getPayrollRun(run.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.payrollLines.set(result.lines ?? []),
      error: (error: unknown) => this.fail(error, 'Detail payroll gagal dimuat.'),
    });
  }

  protected approvePayroll(run: HrisPayrollRun): void {
    this.save(this.api.approvePayrollRun(run.id), 'Payroll berhasil difinalisasi dan dikunci.', () => this.load());
  }

  protected createKpiReview(): void {
    const draft = this.kpiDraft();
    try {
      const metrics = JSON.parse(draft.metricsJson) as HrisKpiMetric[];
      this.save(this.api.createKpiReview({
        employeeId: draft.employeeId,
        periodStart: draft.periodStart,
        periodEnd: draft.periodEnd,
        managerComment: draft.managerComment || undefined,
        metrics,
      }), 'Review KPI berhasil dikirim untuk persetujuan.', () => this.load());
    } catch (error) {
      this.fail(error, 'Format JSON metrik KPI tidak valid.');
    }
  }

  protected approveKpi(review: HrisKpiReview): void {
    this.save(this.api.approveKpiReview(review.id), 'Review KPI berhasil disetujui.', () => this.load());
  }

  protected createJobOpening(): void {
    const draft = this.jobOpeningDraft();
    this.save(this.api.createJobOpening({
      ...draft, closingDate: draft.closingDate || null, status: 'open',
    }), 'Lowongan berhasil dibuat.', () => this.load());
  }

  protected createCandidate(): void {
    const draft = this.candidateDraft();
    this.save(this.api.createCandidate({
      ...draft, openingId: draft.openingId || null, phone: draft.phone || null,
      source: draft.source || null, notes: draft.notes || null,
    }), 'Kandidat berhasil ditambahkan.', () => this.load());
  }

  protected updateCandidateStage(candidate: HrisCandidate, stage: HrisCandidate['stage']): void {
    this.save(this.api.updateCandidate(candidate.id, { stage }), 'Tahap kandidat berhasil diperbarui.', () => this.load());
  }

  protected createLifecycleTask(): void {
    const draft = this.lifecycleDraft();
    this.save(this.api.createLifecycleTask({
      ...draft, dueDate: draft.dueDate || null, notes: draft.notes || null, assignedTo: null,
    }), 'Tugas lifecycle berhasil dibuat.', () => this.load());
  }

  protected completeLifecycleTask(task: HrisLifecycleTask): void {
    this.save(this.api.updateLifecycleTask(task.id, 'completed'), 'Tugas ditandai selesai.', () => this.load());
  }

  protected createEmployeeDocument(): void {
    const draft = this.documentDraft();
    const file = this.documentFile();
    if (!file) {
      this.errorMessage.set('Pilih file dokumen sebelum menyimpan.');
      return;
    }
    this.save(this.api.createEmployeeDocument({
      ...draft, issueDate: draft.issueDate || null, expiryDate: draft.expiryDate || null,
    }, file), 'Dokumen berhasil diunggah ke penyimpanan privat.', () => {
      this.documentFile.set(null);
      this.load();
    });
  }

  protected selectDocumentFile(event: Event): void {
    this.documentFile.set((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  protected downloadEmployeeDocument(document: HrisEmployeeDocument): void {
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.downloadEmployeeDocument(document.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = window.document.createElement('a');
        link.href = url;
        link.download = document.originalFileName || `${document.title}.document`;
        link.click();
        URL.revokeObjectURL(url);
        this.saving.set(false);
      },
      error: (error: unknown) => this.fail(error, 'File dokumen tidak dapat diunduh.'),
    });
  }

  protected archiveEmployeeDocument(document: HrisEmployeeDocument): void {
    this.save(this.api.archiveEmployeeDocument(document.id), 'Dokumen berhasil diarsipkan.', () => this.load());
  }

  protected createTrainingProgram(): void {
    const draft = this.trainingProgramDraft();
    this.save(this.api.createTrainingProgram({
      ...draft, endDate: draft.endDate || null, active: true,
    }), 'Program pelatihan berhasil dibuat.', () => this.load());
  }

  protected createTrainingEnrollment(): void {
    const draft = this.trainingEnrollmentDraft();
    this.save(this.api.createTrainingEnrollment({
      ...draft, notes: draft.notes || null,
    }), 'Karyawan berhasil didaftarkan ke pelatihan.', () => this.load());
  }

  protected updateTrainingEnrollment(enrollment: HrisTrainingEnrollment, status: HrisTrainingEnrollment['status']): void {
    this.save(this.api.updateTrainingEnrollment(enrollment.id, status), 'Status pelatihan berhasil diperbarui.', () => this.load());
  }

  protected decideApproval(item: HrisApproval, decision: 'approved' | 'rejected'): void {
    const message = decision === 'approved' ? 'Permintaan berhasil disetujui.' : 'Permintaan berhasil ditolak.';
    const after = (): void => this.load();
    if (item.type === 'leave') this.save(this.api.decideLeaveRequest(item.id, decision), message, after);
    else if (item.type === 'overtime') this.save(this.api.decideOvertimeRequest(item.id, decision), message, after);
    else if (item.type === 'payroll') this.save(this.api.approvePayrollRun(item.id), 'Payroll berhasil disetujui dan dikunci.', after);
    else this.save(this.api.approveKpiReview(item.id), 'Review KPI berhasil disetujui.', after);
  }

  protected createOrgUnit(): void {
    const draft = this.orgUnitDraft();
    this.save(this.api.createOrgUnit({
      ...draft, parentId: draft.parentId || null, managerEmployeeId: draft.managerEmployeeId || null,
    }), 'Unit organisasi berhasil dibuat.', () => this.load());
  }

  protected createPosition(): void {
    const draft = this.positionDraft();
    this.save(this.api.createPosition({
      ...draft, grade: draft.grade || null, description: draft.description || null,
    }), 'Jabatan berhasil dibuat.', () => this.load());
  }

  protected assignEmployeePosition(): void {
    const draft = this.employeeAssignmentDraft();
    this.save(this.api.assignEmployeePosition({
      ...draft, managerEmployeeId: draft.managerEmployeeId || null,
    }), 'Penempatan karyawan berhasil disimpan.', () => this.load());
  }

  protected submitExpenseClaim(): void {
    const draft = this.expenseClaimDraft();
    this.save(this.api.createExpenseClaim({
      ...draft, amount: Number(draft.amount), receiptStorageKey: draft.receiptStorageKey || null,
    }), 'Klaim reimbursement berhasil diajukan.', () => this.load());
  }

  protected decideExpenseClaim(claim: HrisExpenseClaim, decision: 'approved' | 'rejected' | 'paid'): void {
    this.save(this.api.decideExpenseClaim(claim.id, decision), 'Status klaim berhasil diperbarui.', () => this.load());
  }

  protected refreshLeaveBalances(): void {
    this.load();
  }

  protected applyKpiTemplate(): void {
    const template = this.kpiTemplates().find((item) => item.id === this.selectedKpiTemplate());
    if (!template) return;
    this.kpiDraft.update((draft) => ({
      ...draft,
      metricsJson: JSON.stringify(template.metrics.map((metric) => ({ ...metric, actual: 0 })), null, 2),
    }));
  }

  protected createKpiTemplate(): void {
    const draft = this.kpiTemplateDraft();
    try {
      const metrics = JSON.parse(draft.metricsJson) as HrisKpiTemplate['metrics'];
      this.save(this.api.createKpiTemplate({
        name: draft.name,
        department: draft.department || null,
        jobTitle: draft.jobTitle || null,
        metrics,
        active: true,
      }), 'Template KPI berhasil dibuat.', () => this.load());
    } catch (error) {
      this.fail(error, 'Format JSON metrik template KPI tidak valid.');
    }
  }

  protected createDevelopmentPlan(): void {
    const draft = this.developmentPlanDraft();
    this.save(this.api.createDevelopmentPlan({
      ...draft, dueDate: draft.dueDate || null, managerNote: draft.managerNote || null,
    }), 'Rencana pengembangan berhasil dibuat.', () => this.load());
  }

  protected updateDevelopmentPlan(plan: HrisDevelopmentPlan, status: HrisDevelopmentPlan['status']): void {
    this.save(this.api.updateDevelopmentPlan(plan.id, status, !this.isAdmin()), 'Status rencana berhasil diperbarui.', () => this.load());
  }

  protected createPayrollComponent(): void {
    const draft = this.payrollComponentDraft();
    this.save(this.api.createPayrollComponent({
      ...draft,
      amount: Number(draft.amount),
      effectiveTo: draft.effectiveTo || null,
    }), 'Komponen payroll berhasil disimpan.', () => this.load());
  }

  protected archivePayrollComponent(component: HrisPayrollComponent): void {
    this.save(this.api.archivePayrollComponent(component.id), 'Komponen payroll dinonaktifkan.', () => this.load());
  }

  protected savePayoutAccount(): void {
    const draft = this.payoutDraft();
    this.save(this.api.savePayoutAccount(draft.employeeId, {
      bankName: draft.bankName,
      accountHolder: draft.accountHolder,
      accountNumber: draft.accountNumber,
    }), 'Rekening pembayaran disimpan secara terenkripsi.', () => {
      this.payoutDraft.set({ employeeId: '', bankName: '', accountHolder: '', accountNumber: '' });
    });
  }

  protected downloadPayrollBankCsv(run: HrisPayrollRun): void {
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.exportPayrollBankCsv(run.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `payroll-${run.payrollMonth}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        this.saving.set(false);
        this.successMessage.set('File ekspor bank berhasil dibuat.');
      },
      error: (error: unknown) => this.fail(error, 'Ekspor bank gagal dibuat.'),
    });
  }

  protected loadPayrollTaxReport(): void {
    this.api.getPayrollTaxReport(this.leaveYear()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.payrollTaxReport.set(result),
      error: (error: unknown) => this.fail(error, 'Laporan payroll gagal dimuat.'),
    });
  }

  protected isOwnPayroll(run: HrisPayrollRun): boolean {
    return run.preparedBy === this.auth.user()?.id;
  }

  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
  protected logout(): void { this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']) }); }

  private loadReferences(): void {
    this.api.getEmployees({ page: 1, limit: 100, status: 'active' }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.employees.set(result.data),
      error: (error: unknown) => this.fail(error, 'Daftar karyawan aktif gagal dimuat.'),
    });
    this.api.getShifts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.shifts.set(result.filter((shift) => shift.active)),
      error: (error: unknown) => this.fail(error, 'Daftar shift gagal dimuat.'),
    });
  }

  private save<T>(request: import('rxjs').Observable<T>, message: string, after?: () => void): void {
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(message);
        after?.();
      },
      error: (error: unknown) => this.fail(error, 'Perubahan HRIS gagal disimpan.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.loading.set(false);
    this.saving.set(false);
    this.errorMessage.set(apiErrorMessage(error, fallback));
  }
}
