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

  getPayrollFinanceSettings(): Observable<{
    component_accounts: Record<string, string>; allocation_rules: Record<string, Record<string, string>>;
  }> {
    return this.http.get<ApiEnvelope<{ component_accounts: Record<string, string>; allocation_rules: Record<string, Record<string, string>> }>>(`${this.baseUrl}/payroll/finance/settings`).pipe(map(unwrap));
  }

  savePayrollFinanceSettings(input: { componentAccounts: Record<string, string>; allocationRules: Record<string, Record<string, string>> }): Observable<unknown> {
    return this.http.put<ApiEnvelope<unknown>>(`${this.baseUrl}/payroll/finance/settings`, input).pipe(map(unwrap));
  }

  getPayrollFinanceEntries(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/finance/entries`).pipe(map(unwrap));
  }

  previewPayrollJournal(id: string): Observable<Record<string, unknown>> {
    return this.http.get<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/runs/${id}/journal-preview`).pipe(map(unwrap));
  }

  postPayrollJournal(id: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/runs/${id}/post-journal`, {}).pipe(map(unwrap));
  }

  reversePayrollJournal(id: string, reason: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/runs/${id}/reverse-journal`, { reason }).pipe(map(unwrap));
  }

  getPayrollPayments(id: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/runs/${id}/payments`).pipe(map(unwrap));
  }

  updatePayrollPaymentStatus(id: string, employeeId: string, input: { status: 'pending' | 'paid' | 'failed'; reference?: string; note?: string }): Observable<Record<string, unknown>> {
    return this.http.put<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/runs/${id}/payments/${employeeId}`, input).pipe(map(unwrap));
  }

  reconcilePayrollBank(id: string, input: { statementTotal: number; reference?: string }): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/runs/${id}/bank-reconciliations`, input).pipe(map(unwrap));
  }

  reconcilePayrollBankLines(id: string, lines: Array<{ employeeId: string; statementAmount: number; reference?: string }>): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/runs/${id}/bank-reconciliations/lines`, { lines }).pipe(map(unwrap));
  }

  getPayrollBankReconciliations(id: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/runs/${id}/bank-reconciliations`).pipe(map(unwrap));
  }

  getPayrollPeriodComparison(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/finance/period-comparison`, { params: { from, to } }).pipe(map(unwrap));
  }

  getPayrollCloseChecklist(month: string): Observable<Record<string, unknown>> {
    return this.http.get<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/close-checklist`, { params: { month } }).pipe(map(unwrap));
  }

  updatePayrollCloseChecklist(month: string, tasks: Array<{ key: string; complete: boolean }>): Observable<Record<string, unknown>> {
    return this.http.put<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/close-checklist/${month}`, { tasks }).pipe(map(unwrap));
  }

  lockPayrollCloseChecklist(month: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/close-checklist/${month}/lock`, {}).pipe(map(unwrap));
  }

  getWorkforceBudgets(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/workforce/budgets`, { params: { from, to } }).pipe(map(unwrap));
  }

  saveWorkforceBudget(input: { periodStart: string; periodEnd: string; branchCode?: string; department: string; costCenterCode?: string; payrollBudget: number; headcountBudget: number; trainingBudget: number; recruitmentBudget: number }): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/workforce/budgets`, input).pipe(map(unwrap));
  }

  approveWorkforceBudget(id: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/workforce/budgets/${id}/approve`, {}).pipe(map(unwrap));
  }

  getWorkforceBudgetActuals(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/workforce/budget-actuals`, { params: { from, to } }).pipe(map(unwrap));
  }

  getCompensationChanges(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/compensation-changes`).pipe(map(unwrap));
  }

  requestCompensationChange(input: { employeeId: string; newSalary: string; newAllowance?: string; effectiveDate: string; reason: string }): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/compensation-changes`, input).pipe(map(unwrap));
  }

  decideCompensationChange(id: string, decision: 'approved' | 'rejected', decisionNote?: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/compensation-changes/${id}/decision`, { decision, decisionNote }).pipe(map(unwrap));
  }

  simulateSalaryRaise(input: { percent: number; department?: string; branchCode?: string; headcount?: number }): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/simulate-raise`, input).pipe(map(unwrap));
  }

  getPayrollAnomalies(id: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/runs/${id}/anomalies`).pipe(map(unwrap));
  }

  getDuplicatePayoutAccounts(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/duplicate-payout-accounts`).pipe(map(unwrap));
  }

  getPayrollLiabilities(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/liabilities`).pipe(map(unwrap));
  }

  forecastPayrollLiabilities(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/liabilities/forecast`).pipe(map(unwrap));
  }

  settlePayrollLiability(id: string, input: { settledAmount: number; dueDate?: string; reference?: string }): Observable<Record<string, unknown>> {
    return this.http.put<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/liabilities/${id}/settlement`, input).pipe(map(unwrap));
  }

  getPayrollJournalReconciliation(id: string): Observable<Record<string, unknown>> {
    return this.http.get<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/runs/${id}/journal-reconciliation`).pipe(map(unwrap));
  }

  getPayrollClosePackage(id: string): Observable<Record<string, unknown>> {
    return this.http.get<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/runs/${id}/close-package`).pipe(map(unwrap));
  }

  exportPayrollFinanceAudit(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/payroll/runs/${id}/finance-audit.csv`, { responseType: 'blob' });
  }

  createPayrollCorrection(id: string, input: { description: string; reason: string; lines: Array<{ accountCode: string; description?: string; debit: number; credit: number }> }): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/runs/${id}/corrections`, input).pipe(map(unwrap));
  }

  getPayrollCorrections(id?: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/corrections`, { params: id ? { runId: id } : {} }).pipe(map(unwrap));
  }

  getPayrollPeriodReopenRequests(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payroll/period-reopen-requests`).pipe(map(unwrap));
  }

  requestPayrollPeriodReopen(input: { month: string; reason: string }): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/period-reopen-requests`, input).pipe(map(unwrap));
  }

  decidePayrollPeriodReopen(id: string, decision: 'approved' | 'rejected', decisionNote?: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/period-reopen-requests/${id}/decision`, { decision, decisionNote }).pipe(map(unwrap));
  }

  decidePayrollCorrection(id: string, decision: 'approved' | 'rejected', decisionNote?: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/corrections/${id}/decision`, { decision, decisionNote }).pipe(map(unwrap));
  }

  postPayrollCorrection(id: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/corrections/${id}/post`, {}).pipe(map(unwrap));
  }

  getLaborCostAnalytics(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/labor-cost`, { params: { from, to } }).pipe(map(unwrap));
  }

  getShiftCoverageAnalytics(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/shift-coverage`, { params: { from, to } }).pipe(map(unwrap));
  }

  getShiftBudgetWarnings(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/shift-budget-warnings`, { params: { from, to } }).pipe(map(unwrap));
  }

  getTurnoverAnalytics(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/turnover`, { params: { from, to } }).pipe(map(unwrap));
  }

  getRecruitmentAnalytics(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/recruitment`, { params: { from, to } }).pipe(map(unwrap));
  }

  getTrainingCostAnalytics(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/training-cost`, { params: { from, to } }).pipe(map(unwrap));
  }

  getExpiringHrDocuments(withinDays = 60): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/expiring-documents`, { params: { withinDays } }).pipe(map(unwrap));
  }

  getExpenseAnalytics(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/expenses`, { params: { from, to } }).pipe(map(unwrap));
  }

  requestMyPayoutAccountChange(input: { bankName: string; accountHolder: string; accountNumber: string; reason: string }): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/me/payout-account-change-requests`, input).pipe(map(unwrap));
  }

  getPayoutAccountChangeRequests(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/payout-account-change-requests`).pipe(map(unwrap));
  }

  decidePayoutAccountChange(id: string, decision: 'approved' | 'rejected', decisionNote?: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payout-account-change-requests/${id}/decision`, { decision, decisionNote }).pipe(map(unwrap));
  }

  getExpensePolicies(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/expense-policies`).pipe(map(unwrap));
  }

  saveExpensePolicy(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/expense-policies`, input).pipe(map(unwrap));
  }

  getTravelAdvances(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/travel-advances`).pipe(map(unwrap));
  }

  createTravelAdvance(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/travel-advances`, input).pipe(map(unwrap));
  }

  decideTravelAdvance(id: string, decision: 'approved' | 'rejected' | 'paid'): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/travel-advances/${id}/decision`, { decision }).pipe(map(unwrap));
  }

  settleTravelAdvance(id: string, input: { accountedAmount: number; returnedAmount: number; notes?: string }): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/travel-advances/${id}/settlement`, input).pipe(map(unwrap));
  }

  getEmployeeLoans(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/employee-loans`).pipe(map(unwrap));
  }

  createEmployeeLoan(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/employee-loans`, input).pipe(map(unwrap));
  }

  decideEmployeeLoan(id: string, decision: 'approved' | 'rejected'): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/employee-loans/${id}/decision`, { decision }).pipe(map(unwrap));
  }

  getBenefitPlans(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/benefit-plans`).pipe(map(unwrap));
  }

  saveBenefitPlan(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/benefit-plans`, input).pipe(map(unwrap));
  }

  getEmployeeBenefits(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/employee-benefits`).pipe(map(unwrap));
  }

  enrollEmployeeBenefit(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/employee-benefits`, input).pipe(map(unwrap));
  }

  getBenefitInvoices(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/benefit-invoices`).pipe(map(unwrap));
  }

  createBenefitInvoice(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/benefit-invoices`, input).pipe(map(unwrap));
  }

  markBenefitInvoicePaid(id: string, reference?: string): Observable<Record<string, unknown>> {
    return this.http.post<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/benefit-invoices/${id}/paid`, { reference }).pipe(map(unwrap));
  }

  getTrainingKpiImpact(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/training-kpi-impact`, { params: { from, to } }).pipe(map(unwrap));
  }

  getOvertimePatterns(from: string, to: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<ApiEnvelope<Array<Record<string, unknown>>>>(`${this.baseUrl}/analytics/overtime-patterns`, { params: { from, to } }).pipe(map(unwrap));
  }

  getPayrollCostForecast(): Observable<Record<string, unknown>> {
    return this.http.get<ApiEnvelope<Record<string, unknown>>>(`${this.baseUrl}/payroll/cost-forecast`).pipe(map(unwrap));
  }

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

  checkIn(location?: { latitude: number; longitude: number }): Observable<HrisAttendance> {
    return this.http.post<ApiEnvelope<HrisAttendance>>(`${this.baseUrl}/me/attendance/check-in`, location ?? {}).pipe(map(unwrap));
  }

  checkOut(location?: { latitude: number; longitude: number }): Observable<HrisAttendance> {
    return this.http.post<ApiEnvelope<HrisAttendance>>(`${this.baseUrl}/me/attendance/check-out`, location ?? {}).pipe(map(unwrap));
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
