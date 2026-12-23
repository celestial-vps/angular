import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface HrisGovernanceRecord {
  id: string; record_type: string; employee_id: string | null; subject_employee_id: string | null;
  employee_name?: string; status: string; title: string | null; payload: Record<string, unknown>;
  visibility: string; due_at: string | null; created_at: string;
}
export interface HrisGovernanceAnalytics {
  profileCompleteness: { total: number; incomplete: number };
  upcomingEmploymentDates: Array<Record<string, unknown>>;
  overdueOnboardingTasks: number;
  dueWithin30Days: Array<{ record_type: string; count: number }>;
  scheduleExceptions: Array<Record<string, unknown>>;
  repeatedLateness: Array<Record<string, unknown>>;
}
export interface HrisOfferTemplate { id: string; code: string; name: string; body: string; fields: string[]; active: boolean; updated_at?: string }
export type HrisOfferStatus = 'draft' | 'pending_approval' | 'approved' | 'sent_manually' | 'accepted' | 'declined' | 'withdrawn';
export interface HrisRecruitmentOffer {
  id: string; candidate_id: string; candidate_name: string; candidate_email: string | null; template_id: string | null; template_name: string | null;
  offer_data: Record<string, unknown>; status: HrisOfferStatus; requested_by: string | null; requested_by_name: string | null;
  decided_by: string | null; decided_by_name: string | null; decision_note: string | null; created_at: string; updated_at: string;
}
export interface HrisPerformanceCalibration {
  id: string; cycle_id: string; department: string | null; employee_id: string; employee_code: string; employee_name: string;
  original_score: string; calibrated_score: string; reason: string; calibrated_by: string | null; calibrated_by_name: string | null; created_at: string;
}
type Envelope<T> = T | { message: string; data: T };
const unwrap = <T>(value: Envelope<T>): T => typeof value === 'object' && value !== null && 'message' in value && 'data' in value ? value.data : value as T;

@Injectable({ providedIn: 'root' })
export class HrisGovernanceApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/hris-governance';
  list(filters: { recordType?: string; status?: string; department?: string } = {}): Observable<HrisGovernanceRecord[]> {
    const params = Object.fromEntries(Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])));
    return this.http.get<Envelope<HrisGovernanceRecord[]>>(`${this.base}/records`, { params: new HttpParams({ fromObject: params }) }).pipe(map(unwrap));
  }
  create(input: Record<string, unknown>): Observable<HrisGovernanceRecord> {
    return this.http.post<Envelope<HrisGovernanceRecord>>(`${this.base}/records`, input).pipe(map(unwrap));
  }
  decide(id: string, status: string, note = ''): Observable<HrisGovernanceRecord> {
    return this.http.post<Envelope<HrisGovernanceRecord>>(`${this.base}/records/${id}/decision`, { status, note }).pipe(map(unwrap));
  }
  analytics(): Observable<HrisGovernanceAnalytics> {
    return this.http.get<Envelope<HrisGovernanceAnalytics>>(`${this.base}/analytics`).pipe(map(unwrap));
  }
  audit(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/audit`).pipe(map(unwrap));
  }
  requestTemporaryAccess(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/temporary-access`, input).pipe(map(unwrap));
  }
  temporaryAccessRequests(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/temporary-access`).pipe(map(unwrap));
  }
  decideTemporaryAccess(id: string, status: string): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/temporary-access/${id}/decision`, { status }).pipe(map(unwrap));
  }
  jobCatalog(): Observable<Record<string, unknown>> {
    return this.http.get<Envelope<Record<string, unknown>>>(`${this.base}/job-catalog`).pipe(map(unwrap));
  }
  saveCompetency(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/competencies`, input).pipe(map(unwrap));
  }
  saveJobLevel(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/job-levels`, input).pipe(map(unwrap));
  }
  saveJobFamily(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/job-families`, input).pipe(map(unwrap));
  }
  setPositionCompetencies(positionId: string, competencies: Array<{ competencyId: string; requiredLevel: number }>): Observable<unknown> {
    return this.http.put<Envelope<unknown>>(`${this.base}/positions/${positionId}/competencies`, { competencies }).pipe(map(unwrap));
  }
  competencyGaps(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/competency-gaps`).pipe(map(unwrap));
  }
  assessCompetency(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/competency-assessments`, input).pipe(map(unwrap));
  }
  workPatterns(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/work-patterns`).pipe(map(unwrap));
  }
  saveWorkPattern(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/work-patterns`, input).pipe(map(unwrap));
  }
  assignWorkPattern(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/employee-work-patterns`, input).pipe(map(unwrap));
  }
  employeeWorkPatterns(employeeId: string): Observable<Array<Record<string, unknown>>> {
    return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/employees/${employeeId}/work-patterns`).pipe(map(unwrap));
  }
  saveWorkCalendar(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/work-calendar`, input).pipe(map(unwrap));
  }
  requestAttendanceAdjustment(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/attendance-adjustments`, input).pipe(map(unwrap));
  }
  attendanceAdjustments(): Observable<Array<Record<string, unknown>>> {
    return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/attendance-adjustments`).pipe(map(unwrap));
  }
  decideAttendanceAdjustment(id: string, decision: string, note = ''): Observable<Record<string, unknown>> {
    return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/attendance-adjustments/${id}/decision`, { decision, note }).pipe(map(unwrap));
  }
  organizationOverview(): Observable<Record<string, unknown>> { return this.http.get<Envelope<Record<string, unknown>>>(`${this.base}/organization/overview`).pipe(map(unwrap)); }
  simulateOrganization(input: Record<string, unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/organization/simulate`,input).pipe(map(unwrap)); }
  saveOrganizationSnapshot(input: Record<string, unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/organization/snapshots`,input).pipe(map(unwrap)); }
  organizationSnapshots(): Observable<Array<Record<string,unknown>>> { return this.http.get<Envelope<Array<Record<string,unknown>>>>(`${this.base}/organization/snapshots`).pipe(map(unwrap)); }
  decideOrganizationSnapshot(id:string,decision:string): Observable<Record<string,unknown>> { return this.http.post<Envelope<Record<string,unknown>>>(`${this.base}/organization/snapshots/${id}/decision`,{decision}).pipe(map(unwrap)); }
  applyOrganizationSnapshot(id:string): Observable<Record<string,unknown>> { return this.http.post<Envelope<Record<string,unknown>>>(`${this.base}/organization/snapshots/${id}/apply`,{}).pipe(map(unwrap)); }
  recruitmentAnalytics(): Observable<Record<string, unknown>> { return this.http.get<Envelope<Record<string, unknown>>>(`${this.base}/recruitment/analytics`).pipe(map(unwrap)); }
  internalCandidates(openingId:string): Observable<Array<Record<string,unknown>>> { return this.http.get<Envelope<Array<Record<string,unknown>>>>(`${this.base}/recruitment/openings/${openingId}/internal-candidates`).pipe(map(unwrap)); }
  expressInternalInterest(openingId:string,statement:string): Observable<Record<string,unknown>> { return this.http.post<Envelope<Record<string,unknown>>>(`${this.base}/recruitment/openings/${openingId}/internal-interest`,{statement}).pipe(map(unwrap)); }
  internalInterests(): Observable<Array<Record<string,unknown>>> { return this.http.get<Envelope<Array<Record<string,unknown>>>>(`${this.base}/recruitment/internal-interests`).pipe(map(unwrap)); }
  decideInternalInterest(id:string,status:string): Observable<Record<string,unknown>> { return this.http.post<Envelope<Record<string,unknown>>>(`${this.base}/recruitment/internal-interests/${id}/decision`,{status}).pipe(map(unwrap)); }
  candidateAssessments(candidateId: string): Observable<Array<Record<string, unknown>>> { return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/candidates/${candidateId}/assessments`).pipe(map(unwrap)); }
  createCandidateAssessment(input: Record<string, unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/candidate-assessments`,input).pipe(map(unwrap)); }
  offerTemplates(): Observable<HrisOfferTemplate[]> { return this.http.get<Envelope<HrisOfferTemplate[]>>(`${this.base}/recruitment/offer-templates`).pipe(map(unwrap)); }
  saveOfferTemplate(input: { code: string; name: string; body: string; fields: string[] }): Observable<HrisOfferTemplate> { return this.http.post<Envelope<HrisOfferTemplate>>(`${this.base}/recruitment/offer-templates`, input).pipe(map(unwrap)); }
  offers(status?: HrisOfferStatus | ''): Observable<HrisRecruitmentOffer[]> {
    const params = status ? new HttpParams().set('status', status) : undefined;
    return this.http.get<Envelope<HrisRecruitmentOffer[]>>(`${this.base}/recruitment/offers`, { params }).pipe(map(unwrap));
  }
  createOffer(input: { candidateId: string; templateId: string | null; offerData: Record<string, unknown> }): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/recruitment/offers`, input).pipe(map(unwrap)); }
  decideOffer(id: string, decision: 'approved' | 'declined' | 'withdrawn', note = ''): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/recruitment/offers/${id}/decision`, { decision, note }).pipe(map(unwrap)); }
  calibrations(cycleId?: string): Observable<HrisPerformanceCalibration[]> {
    const params = cycleId ? new HttpParams().set('cycleId', cycleId) : undefined;
    return this.http.get<Envelope<HrisPerformanceCalibration[]>>(`${this.base}/performance/calibrations`, { params }).pipe(map(unwrap));
  }
  createCalibration(input: { cycleId: string; employeeId: string; department: string | null; originalScore: number; calibratedScore: number; reason: string }): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/performance/calibrations`, input).pipe(map(unwrap)); }
  performanceCycles(): Observable<Array<Record<string, unknown>>> { return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/performance/cycles`).pipe(map(unwrap)); }
  createPerformanceCycle(input: Record<string, unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/performance/cycles`,input).pipe(map(unwrap)); }
  setPerformanceCycleStatus(id: string,status: string): Observable<Record<string, unknown>> { return this.http.put<Envelope<Record<string, unknown>>>(`${this.base}/performance/cycles/${id}/status`,{status}).pipe(map(unwrap)); }
  performanceGoals(employeeId?: string): Observable<Array<Record<string, unknown>>> { const params=employeeId?new HttpParams().set('employeeId',employeeId):undefined;return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/performance/goals`,{params}).pipe(map(unwrap)); }
  createPerformanceGoal(input: Record<string, unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/performance/goals`,input).pipe(map(unwrap)); }
  surveys(openOnly=false): Observable<Array<Record<string, unknown>>> { return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/surveys${openOnly?'/open':''}`).pipe(map(unwrap)); }
  createSurvey(input: Record<string, unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/surveys`,input).pipe(map(unwrap)); }
  answerSurvey(id: string,answers: Record<string,unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/surveys/${id}/responses`,{answers}).pipe(map(unwrap)); }
  setSurveyStatus(id: string,status: string): Observable<Record<string, unknown>> { return this.http.put<Envelope<Record<string, unknown>>>(`${this.base}/surveys/${id}/status`,{status}).pipe(map(unwrap)); }
  serviceSla(): Observable<Array<Record<string, unknown>>> { return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/service-sla`).pipe(map(unwrap)); }
  reportSafetyIncident(input: Record<string, unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/safety/incidents`,input).pipe(map(unwrap)); }
  safetyIncidents(): Observable<Array<Record<string, unknown>>> { return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/safety/incidents`).pipe(map(unwrap)); }
  updateSafetyIncident(id:string,input:Record<string,unknown>): Observable<Record<string, unknown>> { return this.http.patch<Envelope<Record<string, unknown>>>(`${this.base}/safety/incidents/${id}`,input).pipe(map(unwrap)); }
  healthChecks(employeeId?:string): Observable<Array<Record<string, unknown>>> { const params=employeeId?new HttpParams().set('employeeId',employeeId):undefined;return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/health-checks`,{params}).pipe(map(unwrap)); }
  createHealthCheck(input:Record<string,unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/health-checks`,input).pipe(map(unwrap)); }
  certifications(employeeId?:string): Observable<Array<Record<string, unknown>>> { const params=employeeId?new HttpParams().set('employeeId',employeeId):undefined;return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/certifications`,{params}).pipe(map(unwrap)); }
  createCertification(input:Record<string,unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/certifications`,input).pipe(map(unwrap)); }
  requestTrainingReimbursement(input:Record<string,unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/training-reimbursements`,input).pipe(map(unwrap)); }
  trainingReimbursements(): Observable<Array<Record<string, unknown>>> { return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/training-reimbursements`).pipe(map(unwrap)); }
  decideTrainingReimbursement(id:string,status:string): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/training-reimbursements/${id}/decision`,{status}).pipe(map(unwrap)); }
  internalFormTemplates(): Observable<Array<Record<string, unknown>>> { return this.http.get<Envelope<Array<Record<string, unknown>>>>(`${this.base}/internal-form-templates`).pipe(map(unwrap)); }
  createInternalFormTemplate(input:Record<string,unknown>): Observable<Record<string, unknown>> { return this.http.post<Envelope<Record<string, unknown>>>(`${this.base}/internal-form-templates`,input).pipe(map(unwrap)); }
}
