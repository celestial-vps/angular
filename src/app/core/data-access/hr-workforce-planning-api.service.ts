import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

type Envelope<T> = T | { message: string; data: T };
const unwrap = <T>(value: Envelope<T>): T => typeof value === 'object' && value !== null && 'message' in value && 'data' in value ? value.data : value as T;
export interface WorkforceScheduleRow { id: string; workDate: string; branchId: string; branchCode: string; branchName: string; employeeId: string; employeeCode: string; employeeName: string; shiftId: string; shiftName: string; startTime: string; endTime: string; notes: string | null; }
export interface WorkforceCoverageRow { workDate: string; branchId: string; branchCode: string; branchName: string; shiftId: string; shiftName: string; requiredCount: number; scheduledCount: number; leaveCount: number; attendedCount: number; scheduleGap: number; leaveCoverageGap: number; attendanceGap: number; }
export interface ShiftRequirement { id: string; branchId: string; branchCode: string; branchName: string; shiftId: string; shiftName: string; dayOfWeek: number; requiredCount: number; }
export interface ShiftSwapRequest { id: string; status: string; reason: string; decisionNote: string | null; createdAt: string; requesterName: string; targetName: string; workDate: string; branchCode: string; requesterShift: string; targetShift: string; }
export interface ShiftSwapOption { requesterAssignmentId: string; targetAssignmentId: string; workDate: string; branchId: string; branchCode: string; requesterShift: string; targetName: string; targetEmployeeCode: string; targetShift: string; }
export interface MyShift { id: string; workDate: string; branchId: string; branchCode: string; branchName: string; shiftId: string; shiftName: string; startTime: string; endTime: string; }
export interface OvertimeBudgetRow { branchId: string; branchCode: string; branchName: string; hoursUsed: number; amountUsed: number; hoursBudget: number; amountBudget: number; status: 'not_configured' | 'within_budget' | 'warning' | 'over_budget'; }
export interface RecurringRosterResult { branchId: string; startDate: string; endDate: string; weeks: number; scheduledCount: number; preservedExistingCount: number; activeEmployeeCount: number; minimumStaffPerShift: number; staffingRequirementsCreated: number; }

@Injectable({ providedIn: 'root' })
export class HrWorkforcePlanningApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/hris-workforce';
  private query(input: Record<string, string | undefined>): HttpParams {
    let params = new HttpParams(); for (const [key, value] of Object.entries(input)) if (value) params = params.set(key, value); return params;
  }
  private get<T>(path: string, params?: HttpParams): Observable<T> { return this.http.get<Envelope<T>>(`${this.baseUrl}${path}`, { params }).pipe(map(unwrap)); }
  private post<T>(path: string, body: unknown): Observable<T> { return this.http.post<Envelope<T>>(`${this.baseUrl}${path}`, body).pipe(map(unwrap)); }
  private put<T>(path: string, body: unknown): Observable<T> { return this.http.put<Envelope<T>>(`${this.baseUrl}${path}`, body).pipe(map(unwrap)); }
  getSchedule(from: string, to: string, branchId: string): Observable<WorkforceScheduleRow[]> { return this.get('/schedule', this.query({ from, to, branchId })); }
  getCoverage(from: string, to: string, branchId: string): Observable<WorkforceCoverageRow[]> { return this.get('/coverage', this.query({ from, to, branchId })); }
  getRequirements(branchId: string): Observable<ShiftRequirement[]> { return this.get('/requirements', this.query({ branchId })); }
  setRequirement(input: { branchId: string; shiftId: string; dayOfWeek: number; requiredCount: number }): Observable<ShiftRequirement> { return this.put('/requirements', input); }
  assign(input: { employeeId: string; shiftId: string; branchId: string; workDate: string; notes: string }): Observable<WorkforceScheduleRow> { return this.post('/schedule', input); }
  generateRecurringRoster(input: { branchId: string; startDate: string; weeks: number; minimumStaffPerShift: number }): Observable<RecurringRosterResult> { return this.post('/schedule/recurring', input); }
  getSwapRequests(): Observable<ShiftSwapRequest[]> { return this.get('/swaps'); }
  decideSwap(id: string, decision: 'approved' | 'rejected', decisionNote = ''): Observable<unknown> { return this.post(`/swaps/${id}/decision`, { decision, decisionNote }); }
  setOvertimeBudget(input: { branchId: string; month: string; hoursBudget: number; amountBudget: number }): Observable<unknown> { return this.put('/overtime-budget', input); }
  getOvertimeBudgets(month: string, branchId: string): Observable<OvertimeBudgetRow[]> { return this.get('/overtime-budget', this.query({ month, branchId })); }
  getMySchedule(from: string, to: string): Observable<MyShift[]> { return this.get('/me/schedule', this.query({ from, to })); }
  getSwapOptions(from: string, to: string): Observable<ShiftSwapOption[]> { return this.get('/me/swap-options', this.query({ from, to })); }
  getMySwapRequests(): Observable<ShiftSwapRequest[]> { return this.get('/me/swaps'); }
  requestSwap(requesterAssignmentId: string, targetAssignmentId: string, reason: string): Observable<unknown> { return this.post('/me/swaps', { requesterAssignmentId, targetAssignmentId, reason }); }
}
