import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  PosCashierReviewSchedule, PosCheckoutAudit, PosCommissionCredit, PosCommissionRule,
  PosHourlyTarget, PosLogbookEntry, PosPrivateCoaching, PosProcedureTemplate,
  PosReviewTask, PosShiftChecklistCompletion, PosShiftChecklistCompliance,
  PosShiftChecklistItemDefinition, PosShiftChecklistPhase, PosShiftChecklistTemplate,
  PosTrainingCompletion, PosTrainingGate,
} from '../../shared/models/pos-productivity.models';

interface ApiResponse<T> {
  data: T;
}

@Injectable({ providedIn: 'root' })
export class PosProductivityApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/pos-productivity';

  listTargets(params: { branchId?: string; from?: string; to?: string } = {}): Observable<PosHourlyTarget[]> {
    return this.get('/targets', params);
  }

  saveTargets(input: { branchId: string; targetDate: string; hours: Array<{ hourOfDay: number; targetAmount: number }> }): Observable<PosHourlyTarget[]> {
    return this.http.put<ApiResponse<PosHourlyTarget[]>>(`${this.baseUrl}/targets`, input).pipe(map((response) => response.data));
  }

  listCommissionRules(branchId?: string): Observable<PosCommissionRule[]> {
    return this.get('/commissions/rules', { branchId });
  }

  createCommissionRule(input: Omit<PosCommissionRule, 'id'>): Observable<PosCommissionRule> {
    return this.http.post<ApiResponse<PosCommissionRule>>(`${this.baseUrl}/commissions/rules`, input).pipe(map((response) => response.data));
  }

  listCommissionCredits(params: { userId?: string; from?: string; to?: string } = {}): Observable<PosCommissionCredit[]> {
    return this.get('/commissions/credits', params);
  }

  calculateCommission(input: { saleId: string; allocations: Array<{ userId: string; sharePercent: number }> }): Observable<PosCommissionCredit[]> {
    return this.http.post<ApiResponse<PosCommissionCredit[]>>(`${this.baseUrl}/commissions/calculate`, input).pipe(map((response) => response.data));
  }

  listLogbook(branchId?: string): Observable<PosLogbookEntry[]> {
    return this.get('/logbook', { branchId });
  }

  createLogbook(input: Omit<PosLogbookEntry, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'branchName'>): Observable<PosLogbookEntry> {
    return this.http.post<ApiResponse<PosLogbookEntry>>(`${this.baseUrl}/logbook`, input).pipe(map((response) => response.data));
  }

  listReviewTasks(params: { branchId?: string; status?: string } = {}): Observable<PosReviewTask[]> {
    return this.get('/review-tasks', params);
  }

  createReviewTask(input: Partial<PosReviewTask> & { branchId: string; taskType: string; title: string }): Observable<PosReviewTask> {
    return this.http.post<ApiResponse<PosReviewTask>>(`${this.baseUrl}/review-tasks`, input).pipe(map((response) => response.data));
  }

  decideReviewTask(id: string, status: 'in_review' | 'completed' | 'dismissed', decisionNote: string): Observable<PosReviewTask> {
    return this.http.patch<ApiResponse<PosReviewTask>>(`${this.baseUrl}/review-tasks/${id}/decision`, { status, decisionNote })
      .pipe(map((response) => response.data));
  }

  listCoaching(cashierId?: string): Observable<PosPrivateCoaching[]> {
    return this.get('/coaching', { cashierId });
  }

  createCoaching(input: Omit<PosPrivateCoaching, 'id' | 'authorId' | 'cashierName' | 'createdAt'>): Observable<PosPrivateCoaching> {
    return this.http.post<ApiResponse<PosPrivateCoaching>>(`${this.baseUrl}/coaching`, input).pipe(map((response) => response.data));
  }

  listProcedureTemplates(branchId?: string): Observable<PosProcedureTemplate[]> {
    return this.get('/procedure-templates', { branchId });
  }

  createProcedureTemplate(input: Omit<PosProcedureTemplate, 'id'>): Observable<PosProcedureTemplate> {
    return this.http.post<ApiResponse<PosProcedureTemplate>>(`${this.baseUrl}/procedure-templates`, input).pipe(map((response) => response.data));
  }

  updateProcedureTemplate(id: string, input: Omit<PosProcedureTemplate, 'id'>): Observable<PosProcedureTemplate> {
    return this.http.put<ApiResponse<PosProcedureTemplate>>(`${this.baseUrl}/procedure-templates/${id}`, input).pipe(map((response) => response.data));
  }

  listCheckoutAudits(params: { branchId?: string; status?: string } = {}): Observable<PosCheckoutAudit[]> {
    return this.get('/checkout-audits', params);
  }

  sampleCheckoutAudits(input: { branchId: string; from: string; to: string; samplingRate: number; limit: number }): Observable<PosCheckoutAudit[]> {
    return this.http.post<ApiResponse<PosCheckoutAudit[]>>(`${this.baseUrl}/checkout-audits/sample`, input).pipe(map((response) => response.data));
  }

  reviewCheckoutAudit(id: string, input: { status: 'passed' | 'failed' | 'waived'; checklist: PosCheckoutAudit['checklist']; findings: string }): Observable<PosCheckoutAudit> {
    return this.http.patch<ApiResponse<PosCheckoutAudit>>(`${this.baseUrl}/checkout-audits/${id}/review`, input).pipe(map((response) => response.data));
  }

  listReviewSchedules(params: { branchId?: string; from?: string; to?: string } = {}): Observable<PosCashierReviewSchedule[]> {
    return this.get('/review-schedules', params);
  }

  listShiftChecklistTemplates(params: { branchId?: string; phase?: PosShiftChecklistPhase } = {}): Observable<PosShiftChecklistTemplate[]> {
    return this.get('/shift-checklists/templates', params);
  }

  createShiftChecklistTemplate(input: {
    branchId: string | null;
    phase: PosShiftChecklistPhase;
    code: string;
    title: string;
    items: PosShiftChecklistItemDefinition[];
    active: boolean;
  }): Observable<PosShiftChecklistTemplate> {
    return this.http.post<ApiResponse<PosShiftChecklistTemplate>>(`${this.baseUrl}/shift-checklists/templates`, input)
      .pipe(map((response) => response.data));
  }

  updateShiftChecklistTemplate(id: string, input: {
    branchId: string | null;
    phase: PosShiftChecklistPhase;
    code: string;
    title: string;
    items: PosShiftChecklistItemDefinition[];
    active: boolean;
  }): Observable<PosShiftChecklistTemplate> {
    return this.http.put<ApiResponse<PosShiftChecklistTemplate>>(`${this.baseUrl}/shift-checklists/templates/${id}`, input)
      .pipe(map((response) => response.data));
  }

  deactivateShiftChecklistTemplate(id: string): Observable<PosShiftChecklistTemplate> {
    return this.http.patch<ApiResponse<PosShiftChecklistTemplate>>(
      `${this.baseUrl}/shift-checklists/templates/${id}/deactivate`, {}
    ).pipe(map((response) => response.data));
  }

  completeShiftChecklist(shiftId: string, input: {
    templateId: string;
    items: Array<{ itemKey: string; completed: boolean; note?: string | null }>;
  }): Observable<PosShiftChecklistCompletion> {
    return this.http.post<ApiResponse<PosShiftChecklistCompletion>>(
      `${this.baseUrl}/cashier-shifts/${shiftId}/checklists`, input
    ).pipe(map((response) => response.data));
  }

  getShiftChecklistCompliance(params: {
    branchId?: string;
    phase?: PosShiftChecklistPhase;
    from: string;
    to: string;
  }): Observable<PosShiftChecklistCompliance[]> {
    return this.get('/shift-checklists/compliance', params);
  }

  saveReviewSchedule(input: Omit<PosCashierReviewSchedule, 'id' | 'branchName' | 'cashierName' | 'reviewerName'>): Observable<PosCashierReviewSchedule> {
    return this.http.post<ApiResponse<PosCashierReviewSchedule>>(`${this.baseUrl}/review-schedules`, input).pipe(map((response) => response.data));
  }

  listTrainingGates(): Observable<PosTrainingGate[]> {
    return this.http.get<ApiResponse<PosTrainingGate[]>>(`${this.baseUrl}/training/gates`).pipe(map((response) => response.data));
  }

  saveTrainingGate(input: PosTrainingGate): Observable<PosTrainingGate> {
    return this.http.put<ApiResponse<PosTrainingGate>>(`${this.baseUrl}/training/gates`, input).pipe(map((response) => response.data));
  }

  listTrainingCompletions(userId?: string): Observable<PosTrainingCompletion[]> {
    return this.get('/training/completions', { userId });
  }

  recordTrainingCompletion(input: { userId: string; trainingKey: string; expiresAt?: string | null; note?: string | null }): Observable<PosTrainingCompletion> {
    return this.http.post<ApiResponse<PosTrainingCompletion>>(`${this.baseUrl}/training/completions`, input).pipe(map((response) => response.data));
  }

  checkTrainingPermission(permissionKey: string): Observable<{ required: boolean; completed: boolean; trainingKey: string | null }> {
    return this.http.get<ApiResponse<{ required: boolean; completed: boolean; trainingKey: string | null }>>(
      `${this.baseUrl}/training/permissions/${encodeURIComponent(permissionKey)}/check`
    ).pipe(map((response) => response.data));
  }

  private get<T>(path: string, values: Record<string, string | undefined>): Observable<T> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(values)) {
      if (value) params = params.set(key, value);
    }
    return this.http.get<ApiResponse<T>>(`${this.baseUrl}${path}`, { params }).pipe(map((response) => response.data));
  }
}
