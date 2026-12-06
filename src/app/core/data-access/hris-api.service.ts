import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  HrisAttendance,
  HrisApproval,
  HrisAuditLog,
  HrisCandidate,
  HrisDevelopmentPlan,
  HrisEmployeeAssignment,
  HrisEmployeeDocument,
  HrisExpenseClaim,
  HrisEmployee,
  HrisKpiTemplate,
  HrisLeaveBalance,
  HrisJobOpening,
  HrisKpiMetric,
  HrisKpiReview,
  HrisLifecycleTask,
  HrisLeavePolicy,
  HrisLeaveRequest,
  HrisOvertimeRequest,
  HrisPage,
  HrisPayrollLine,
  HrisPayrollRules,
  HrisPayrollRun,
  HrisPayrollComponent,
  HrisPayrollTaxReportRow,
  HrisOrgStructure,
  HrisPosition,
  HrisReportSummary,
  HrisShift,
  HrisTrainingEnrollment,
  HrisTrainingProgram,
} from '../../features/admin/domain/models/hris.models';

type ApiEnvelope<T> = T | { message: string; data: T };
const unwrap = <T>(response: ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'message' in response && 'data' in response
    ? response.data
    : response as T;

@Injectable({ providedIn: 'root' })
export class HrisApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/hris';

  getEmployees(query: { page?: number; limit?: number; search?: string; status?: string } = {}): Observable<HrisPage<HrisEmployee>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisEmployee>>>(`${this.baseUrl}/employees`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createEmployee(input: Partial<HrisEmployee> & {
    employeeCode: string; fullName: string; department: string; jobTitle: string; hireDate: string;
  }): Observable<HrisEmployee> {
    return this.http.post<ApiEnvelope<HrisEmployee>>(`${this.baseUrl}/employees`, input).pipe(map(unwrap));
  }

  getShifts(): Observable<HrisShift[]> {
    return this.http.get<ApiEnvelope<HrisShift[]>>(`${this.baseUrl}/shifts`).pipe(map(unwrap));
  }

  createShift(input: {
    name: string; startTime: string; endTime: string; breakMinutes: number; graceMinutes: number;
  }): Observable<HrisShift> {
    return this.http.post<ApiEnvelope<HrisShift>>(`${this.baseUrl}/shifts`, input).pipe(map(unwrap));
  }

  assignShift(input: { employeeId: string; shiftId: string; workDate: string; notes?: string }): Observable<unknown> {
    return this.http.post<ApiEnvelope<unknown>>(`${this.baseUrl}/shift-assignments`, input).pipe(map(unwrap));
  }

  getAttendance(mine = false, query: { page?: number; limit?: number; from?: string; to?: string } = {}): Observable<HrisPage<HrisAttendance>> {
    const path = mine ? '/me/attendance' : '/attendance';
    return this.http.get<ApiEnvelope<HrisPage<HrisAttendance>>>(`${this.baseUrl}${path}`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  checkIn(): Observable<HrisAttendance> {
    return this.http.post<ApiEnvelope<HrisAttendance>>(`${this.baseUrl}/me/attendance/check-in`, {}).pipe(map(unwrap));
  }

  checkOut(): Observable<HrisAttendance> {
    return this.http.post<ApiEnvelope<HrisAttendance>>(`${this.baseUrl}/me/attendance/check-out`, {}).pipe(map(unwrap));
  }

  adjustAttendance(input: {
    employeeId: string;
    attendanceDate: string;
    status: HrisAttendance['status'];
    checkInAt?: string | null;
    checkOutAt?: string | null;
    correctionNote: string;
  }): Observable<HrisAttendance> {
    return this.http.post<ApiEnvelope<HrisAttendance>>(`${this.baseUrl}/attendance/adjustments`, input).pipe(map(unwrap));
  }

  getLeavePolicies(mine = false): Observable<HrisLeavePolicy[]> {
    const path = mine ? '/me/leave-policies' : '/leave-policies';
    return this.http.get<ApiEnvelope<HrisLeavePolicy[]>>(`${this.baseUrl}${path}`).pipe(map(unwrap));
  }

  createLeavePolicy(input: Omit<HrisLeavePolicy, 'id'>): Observable<HrisLeavePolicy> {
    return this.http.post<ApiEnvelope<HrisLeavePolicy>>(`${this.baseUrl}/leave-policies`, input).pipe(map(unwrap));
  }

  getLeaveRequests(mine = false, query: { page?: number; limit?: number; status?: string } = {}): Observable<HrisPage<HrisLeaveRequest>> {
    const path = mine ? '/me/leave-requests' : '/leave-requests';
    return this.http.get<ApiEnvelope<HrisPage<HrisLeaveRequest>>>(`${this.baseUrl}${path}`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createLeaveRequest(input: {
    policyId: string; startDate: string; endDate: string; requestedDays: number; reason: string;
  }): Observable<HrisLeaveRequest> {
    return this.http.post<ApiEnvelope<HrisLeaveRequest>>(`${this.baseUrl}/me/leave-requests`, input).pipe(map(unwrap));
  }

  decideLeaveRequest(id: string, decision: 'approved' | 'rejected', decisionNote?: string): Observable<HrisLeaveRequest> {
    return this.http.post<ApiEnvelope<HrisLeaveRequest>>(`${this.baseUrl}/leave-requests/${id}/decision`, {
      decision, decisionNote,
    }).pipe(map(unwrap));
  }

  getOvertimeRequests(mine = false, query: { page?: number; limit?: number; status?: string } = {}): Observable<HrisPage<HrisOvertimeRequest>> {
    const path = mine ? '/me/overtime-requests' : '/overtime-requests';
    return this.http.get<ApiEnvelope<HrisPage<HrisOvertimeRequest>>>(`${this.baseUrl}${path}`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createOvertimeRequest(input: {
    workDate: string; hours: number; multiplier: number; reason: string;
  }): Observable<HrisOvertimeRequest> {
    return this.http.post<ApiEnvelope<HrisOvertimeRequest>>(`${this.baseUrl}/me/overtime-requests`, input).pipe(map(unwrap));
  }

  decideOvertimeRequest(id: string, decision: 'approved' | 'rejected', decisionNote?: string): Observable<HrisOvertimeRequest> {
    return this.http.post<ApiEnvelope<HrisOvertimeRequest>>(`${this.baseUrl}/overtime-requests/${id}/decision`, {
      decision, decisionNote,
    }).pipe(map(unwrap));
  }

  getPayrollRules(): Observable<HrisPayrollRules[]> {
    return this.http.get<ApiEnvelope<HrisPayrollRules[]>>(`${this.baseUrl}/payroll/rules`).pipe(map(unwrap));
  }

  createPayrollRules(input: Omit<HrisPayrollRules, 'id'>): Observable<HrisPayrollRules> {
    return this.http.post<ApiEnvelope<HrisPayrollRules>>(`${this.baseUrl}/payroll/rules`, input).pipe(map(unwrap));
  }

  getPayrollRuns(query: { page?: number; limit?: number } = {}): Observable<HrisPage<HrisPayrollRun>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisPayrollRun>>>(`${this.baseUrl}/payroll/runs`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  getPayrollRun(id: string): Observable<HrisPayrollRun> {
    return this.http.get<ApiEnvelope<HrisPayrollRun>>(`${this.baseUrl}/payroll/runs/${id}`).pipe(map(unwrap));
  }

  createPayrollRun(payrollMonth: string): Observable<HrisPayrollRun> {
    return this.http.post<ApiEnvelope<HrisPayrollRun>>(`${this.baseUrl}/payroll/runs`, { payrollMonth }).pipe(map(unwrap));
  }

  approvePayrollRun(id: string): Observable<HrisPayrollRun> {
    return this.http.post<ApiEnvelope<HrisPayrollRun>>(`${this.baseUrl}/payroll/runs/${id}/approve`, {}).pipe(map(unwrap));
  }

  getMyPayslips(query: { page?: number; limit?: number } = {}): Observable<HrisPage<HrisPayrollLine>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisPayrollLine>>>(`${this.baseUrl}/me/pay-slips`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  getKpiReviews(mine = false, query: { page?: number; limit?: number; status?: string } = {}): Observable<HrisPage<HrisKpiReview>> {
    const path = mine ? '/me/kpi-reviews' : '/kpi-reviews';
    return this.http.get<ApiEnvelope<HrisPage<HrisKpiReview>>>(`${this.baseUrl}${path}`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createKpiReview(input: {
    employeeId: string; periodStart: string; periodEnd: string; metrics: HrisKpiMetric[]; managerComment?: string;
  }): Observable<HrisKpiReview> {
    return this.http.post<ApiEnvelope<HrisKpiReview>>(`${this.baseUrl}/kpi-reviews`, input).pipe(map(unwrap));
  }

  approveKpiReview(id: string): Observable<HrisKpiReview> {
    return this.http.post<ApiEnvelope<HrisKpiReview>>(`${this.baseUrl}/kpi-reviews/${id}/approve`, {}).pipe(map(unwrap));
  }

  getJobOpenings(query: { page?: number; limit?: number; search?: string; status?: string } = {}): Observable<HrisPage<HrisJobOpening>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisJobOpening>>>(`${this.baseUrl}/recruitment/openings`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createJobOpening(input: Omit<HrisJobOpening, 'id'>): Observable<HrisJobOpening> {
    return this.http.post<ApiEnvelope<HrisJobOpening>>(`${this.baseUrl}/recruitment/openings`, input).pipe(map(unwrap));
  }

  getCandidates(query: { page?: number; limit?: number; search?: string; stage?: string } = {}): Observable<HrisPage<HrisCandidate>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisCandidate>>>(`${this.baseUrl}/recruitment/candidates`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createCandidate(input: {
    openingId: string | null; fullName: string; email: string; phone: string | null; source: string | null; notes: string | null;
  }): Observable<HrisCandidate> {
    return this.http.post<ApiEnvelope<HrisCandidate>>(`${this.baseUrl}/recruitment/candidates`, input).pipe(map(unwrap));
  }

  updateCandidate(id: string, input: { stage: HrisCandidate['stage'] }): Observable<HrisCandidate> {
    return this.http.patch<ApiEnvelope<HrisCandidate>>(`${this.baseUrl}/recruitment/candidates/${id}`, input).pipe(map(unwrap));
  }

  getLifecycleTasks(query: { page?: number; limit?: number; lifecycleType?: string; status?: string } = {}): Observable<HrisPage<HrisLifecycleTask>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisLifecycleTask>>>(`${this.baseUrl}/lifecycle/tasks`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createLifecycleTask(input: {
    employeeId: string; lifecycleType: HrisLifecycleTask['lifecycleType']; taskName: string;
    dueDate: string | null; notes: string | null; assignedTo: string | null;
  }): Observable<HrisLifecycleTask> {
    return this.http.post<ApiEnvelope<HrisLifecycleTask>>(`${this.baseUrl}/lifecycle/tasks`, input).pipe(map(unwrap));
  }

  updateLifecycleTask(id: string, status: HrisLifecycleTask['status']): Observable<HrisLifecycleTask> {
    return this.http.patch<ApiEnvelope<HrisLifecycleTask>>(`${this.baseUrl}/lifecycle/tasks/${id}`, { status }).pipe(map(unwrap));
  }

  getEmployeeDocuments(query: { page?: number; limit?: number; employeeId?: string; status?: string } = {}): Observable<HrisPage<HrisEmployeeDocument>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisEmployeeDocument>>>(`${this.baseUrl}/documents`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createEmployeeDocument(input: {
    employeeId: string; category: string; title: string; issueDate: string | null; expiryDate: string | null;
  }, file: File): Observable<HrisEmployeeDocument> {
    const formData = new FormData();
    formData.set('employeeId', input.employeeId);
    formData.set('category', input.category);
    formData.set('title', input.title);
    if (input.issueDate) formData.set('issueDate', input.issueDate);
    if (input.expiryDate) formData.set('expiryDate', input.expiryDate);
    formData.set('file', file);
    return this.http.post<ApiEnvelope<HrisEmployeeDocument>>(`${this.baseUrl}/documents`, formData).pipe(map(unwrap));
  }

  downloadEmployeeDocument(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/documents/${id}/file`, { responseType: 'blob' });
  }

  archiveEmployeeDocument(id: string): Observable<HrisEmployeeDocument> {
    return this.http.post<ApiEnvelope<HrisEmployeeDocument>>(`${this.baseUrl}/documents/${id}/archive`, {}).pipe(map(unwrap));
  }

  getTrainingPrograms(query: { page?: number; limit?: number; active?: boolean } = {}): Observable<HrisPage<HrisTrainingProgram>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisTrainingProgram>>>(`${this.baseUrl}/training/programs`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createTrainingProgram(input: Omit<HrisTrainingProgram, 'id'>): Observable<HrisTrainingProgram> {
    return this.http.post<ApiEnvelope<HrisTrainingProgram>>(`${this.baseUrl}/training/programs`, input).pipe(map(unwrap));
  }

  getTrainingEnrollments(query: { page?: number; limit?: number; status?: string } = {}): Observable<HrisPage<HrisTrainingEnrollment>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisTrainingEnrollment>>>(`${this.baseUrl}/training/enrollments`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createTrainingEnrollment(input: { programId: string; employeeId: string; notes: string | null }): Observable<HrisTrainingEnrollment> {
    return this.http.post<ApiEnvelope<HrisTrainingEnrollment>>(`${this.baseUrl}/training/enrollments`, input).pipe(map(unwrap));
  }

  updateTrainingEnrollment(id: string, status: HrisTrainingEnrollment['status']): Observable<HrisTrainingEnrollment> {
    return this.http.patch<ApiEnvelope<HrisTrainingEnrollment>>(`${this.baseUrl}/training/enrollments/${id}`, { status }).pipe(map(unwrap));
  }

  getReports(): Observable<HrisReportSummary> {
    return this.http.get<ApiEnvelope<HrisReportSummary>>(`${this.baseUrl}/reports`).pipe(map(unwrap));
  }

  getApprovals(): Observable<HrisApproval[]> {
    return this.http.get<ApiEnvelope<HrisApproval[]>>(`${this.baseUrl}/approvals`).pipe(map(unwrap));
  }

  getHrisAuditLogs(query: { page?: number; limit?: number } = {}): Observable<HrisPage<HrisAuditLog>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisAuditLog>>>(`${this.baseUrl}/audit-logs`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  getOrgStructure(): Observable<HrisOrgStructure> {
    return this.http.get<ApiEnvelope<HrisOrgStructure>>(`${this.baseUrl}/org-structure`).pipe(map(unwrap));
  }

  createOrgUnit(input: { code: string; name: string; parentId: string | null; managerEmployeeId: string | null }): Observable<unknown> {
    return this.http.post<ApiEnvelope<unknown>>(`${this.baseUrl}/org-units`, input).pipe(map(unwrap));
  }

  createPosition(input: { code: string; title: string; grade: string | null; description: string | null }): Observable<HrisPosition> {
    return this.http.post<ApiEnvelope<HrisPosition>>(`${this.baseUrl}/positions`, input).pipe(map(unwrap));
  }

  assignEmployeePosition(input: {
    employeeId: string; orgUnitId: string; positionId: string; managerEmployeeId: string | null; effectiveFrom: string;
  }): Observable<HrisEmployeeAssignment> {
    return this.http.post<ApiEnvelope<HrisEmployeeAssignment>>(`${this.baseUrl}/employee-assignments`, input).pipe(map(unwrap));
  }

  getLeaveBalances(year: number, mine = false): Observable<HrisLeaveBalance[]> {
    const path = mine ? '/me/leave-balance' : '/leave-balances';
    return this.http.get<ApiEnvelope<HrisLeaveBalance[]>>(`${this.baseUrl}${path}`, {
      params: this.params({ year }),
    }).pipe(map(unwrap));
  }

  getLeaveCalendar(from: string, to: string): Observable<HrisLeaveRequest[]> {
    return this.http.get<ApiEnvelope<HrisLeaveRequest[]>>(`${this.baseUrl}/leave-calendar`, {
      params: this.params({ from, to }),
    }).pipe(map(unwrap));
  }

  getExpenseClaims(mine = false, query: { page?: number; limit?: number; status?: string } = {}): Observable<HrisPage<HrisExpenseClaim>> {
    const path = mine ? '/me/expense-claims' : '/expense-claims';
    return this.http.get<ApiEnvelope<HrisPage<HrisExpenseClaim>>>(`${this.baseUrl}${path}`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createExpenseClaim(input: {
    category: string; amount: number; expenseDate: string; description: string; receiptStorageKey: string | null;
  }): Observable<HrisExpenseClaim> {
    return this.http.post<ApiEnvelope<HrisExpenseClaim>>(`${this.baseUrl}/me/expense-claims`, input).pipe(map(unwrap));
  }

  decideExpenseClaim(id: string, decision: 'approved' | 'rejected' | 'paid'): Observable<HrisExpenseClaim> {
    return this.http.post<ApiEnvelope<HrisExpenseClaim>>(`${this.baseUrl}/expense-claims/${id}/decision`, { decision }).pipe(map(unwrap));
  }

  getKpiTemplates(): Observable<HrisKpiTemplate[]> {
    return this.http.get<ApiEnvelope<HrisKpiTemplate[]>>(`${this.baseUrl}/kpi-templates`).pipe(map(unwrap));
  }

  createKpiTemplate(input: Omit<HrisKpiTemplate, 'id'>): Observable<HrisKpiTemplate> {
    return this.http.post<ApiEnvelope<HrisKpiTemplate>>(`${this.baseUrl}/kpi-templates`, input).pipe(map(unwrap));
  }

  getDevelopmentPlans(mine = false, query: { page?: number; limit?: number; status?: string } = {}): Observable<HrisPage<HrisDevelopmentPlan>> {
    const path = mine ? '/me/development-plans' : '/development-plans';
    return this.http.get<ApiEnvelope<HrisPage<HrisDevelopmentPlan>>>(`${this.baseUrl}${path}`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createDevelopmentPlan(input: {
    employeeId: string; title: string; objective: string; action: string; dueDate: string | null; managerNote: string | null;
  }): Observable<HrisDevelopmentPlan> {
    return this.http.post<ApiEnvelope<HrisDevelopmentPlan>>(`${this.baseUrl}/development-plans`, input).pipe(map(unwrap));
  }

  updateDevelopmentPlan(id: string, status: HrisDevelopmentPlan['status'], mine = false): Observable<HrisDevelopmentPlan> {
    const path = mine ? '/me/development-plans' : '/development-plans';
    return this.http.patch<ApiEnvelope<HrisDevelopmentPlan>>(`${this.baseUrl}${path}/${id}`, { status }).pipe(map(unwrap));
  }

  getPayrollComponents(query: { page?: number; limit?: number; employeeId?: string } = {}): Observable<HrisPage<HrisPayrollComponent>> {
    return this.http.get<ApiEnvelope<HrisPage<HrisPayrollComponent>>>(`${this.baseUrl}/payroll/components`, {
      params: this.params(query),
    }).pipe(map(unwrap));
  }

  createPayrollComponent(input: {
    employeeId: string; name: string; componentType: HrisPayrollComponent['componentType']; amount: number;
    taxable: boolean; includedInBpjsBase: boolean; effectiveFrom: string; effectiveTo: string | null;
  }): Observable<HrisPayrollComponent> {
    return this.http.post<ApiEnvelope<HrisPayrollComponent>>(`${this.baseUrl}/payroll/components`, input).pipe(map(unwrap));
  }

  archivePayrollComponent(id: string): Observable<HrisPayrollComponent> {
    return this.http.post<ApiEnvelope<HrisPayrollComponent>>(`${this.baseUrl}/payroll/components/${id}/archive`, {}).pipe(map(unwrap));
  }

  savePayoutAccount(employeeId: string, input: { bankName: string; accountHolder: string; accountNumber: string }): Observable<unknown> {
    return this.http.post<ApiEnvelope<unknown>>(`${this.baseUrl}/employees/${employeeId}/payout-account`, input).pipe(map(unwrap));
  }

  getPayrollTaxReport(year: number): Observable<HrisPayrollTaxReportRow[]> {
    return this.http.get<ApiEnvelope<HrisPayrollTaxReportRow[]>>(`${this.baseUrl}/payroll/tax-report`, {
      params: this.params({ year }),
    }).pipe(map(unwrap));
  }

  exportPayrollBankCsv(payrollRunId: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/payroll/runs/${payrollRunId}/export-bank.csv`, { responseType: 'blob' });
  }

  private params(query: Record<string, string | number | boolean | undefined>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    }
    return params;
  }
}
