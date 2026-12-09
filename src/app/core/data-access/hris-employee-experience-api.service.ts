import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface EmployeeDirectoryRecord {
  id: string; employeeCode: string; fullName: string; email: string | null; phone: string | null;
  department: string; jobTitle: string; employmentType: string; hireDate: string;
  employmentEndDate: string | null; status: string; branchId: string | null;
  managerName: string | null; positionTitle: string | null;
}
export interface HrisContract {
  id: string; employee_id: string; employeeName?: string; employeeCode?: string;
  contract_type: string; start_date: string; end_date: string | null; status: string;
  daysUntilExpiry?: number | null; notes?: string | null;
}
export interface HrisProfileRequest {
  id: string; employeeName?: string; employeeCode?: string; proposed_data: Record<string, unknown>;
  reason: string; status: string; created_at: string;
}
export interface HrisServiceRequest {
  id: string; employeeName?: string; employeeCode?: string; category: string; subject: string;
  description: string; status: string; resolution?: string | null; created_at: string;
}
export interface HrisCustomField { fieldKey: string; label: string; entityType: string; valueType: string; options: unknown[]; isSensitive: boolean; }
export interface HrisRetentionPolicy { documentType: string; retentionMonths: number; archiveAfterExit: boolean; deleteAfterRetention: boolean; }
export interface HrisRecognition { id: string; fromName: string; toName: string; title: string; message: string; visibility: string; createdAt: string; }
type Envelope<T> = T | { message: string; data: T };
const unwrap = <T>(res: Envelope<T>): T => typeof res === 'object' && res !== null && 'message' in res && 'data' in res ? res.data : res as T;

@Injectable({ providedIn: 'root' })
export class HrisEmployeeExperienceApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/hris';
  private get<T>(path: string, params?: Record<string, string>): Observable<T> {
    return this.http.get<Envelope<T>>(`${this.base}${path}`, { params: params ? new HttpParams({ fromObject: params }) : undefined }).pipe(map(unwrap));
  }
  private post<T>(path: string, body: unknown): Observable<T> { return this.http.post<Envelope<T>>(`${this.base}${path}`, body).pipe(map(unwrap)); }
  directory(search = '', status = ''): Observable<{ data: EmployeeDirectoryRecord[]; pagination: { total: number } }> {
    return this.get('/employee-experience/directory', { search, ...(status ? { status } : {}) });
  }
  history(employeeId: string): Observable<Array<Record<string, unknown>>> {
    return this.get(`/employee-experience/history/${employeeId}`);
  }
  recordHistory(input: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.post('/employee-experience/history', input);
  }
  contracts(): Observable<HrisContract[]> { return this.get('/employee-experience/contracts'); }
  expiringContracts(): Observable<HrisContract[]> { return this.get('/employee-experience/contracts/expiring'); }
  createContract(input: Partial<HrisContract> & { employee_id: string; contract_type: string; start_date: string }): Observable<HrisContract> {
    return this.post('/employee-experience/contracts', { employeeId: input.employee_id, contractType: input.contract_type, startDate: input.start_date, endDate: input.end_date || null, notes: input.notes || '' });
  }
  profileRequests(admin = false): Observable<HrisProfileRequest[]> { return this.get(admin ? '/employee-experience/profile-change-requests' : '/me/profile-change-requests'); }
  submitProfileChange(input: { proposedData: Record<string, unknown>; reason: string }): Observable<HrisProfileRequest> { return this.post('/me/profile-change-requests', input); }
  decideProfileChange(id: string, decision: 'approved' | 'rejected', note = ''): Observable<HrisProfileRequest> {
    return this.post(`/employee-experience/profile-change-requests/${id}/decision`, { decision, note });
  }
  contacts(): Observable<Array<Record<string, unknown>>> { return this.get('/me/contacts'); }
  createContact(input: Record<string, unknown>): Observable<Record<string, unknown>> { return this.post('/me/contacts', input); }
  serviceRequests(admin = false): Observable<HrisServiceRequest[]> { return this.get(admin ? '/employee-experience/service-requests' : '/me/service-requests'); }
  createServiceRequest(input: Pick<HrisServiceRequest, 'category' | 'subject' | 'description'>): Observable<HrisServiceRequest> { return this.post('/me/service-requests', input); }
  updateServiceRequest(id: string, input: Partial<HrisServiceRequest>): Observable<HrisServiceRequest> {
    return this.http.patch<Envelope<HrisServiceRequest>>(`${this.base}/employee-experience/service-requests/${id}`, input).pipe(map(unwrap));
  }
  customFields(): Observable<HrisCustomField[]> { return this.get('/employee-experience/custom-fields'); }
  createCustomField(input: Partial<HrisCustomField>): Observable<HrisCustomField> { return this.post('/employee-experience/custom-fields', input); }
  retentionPolicies(): Observable<HrisRetentionPolicy[]> { return this.get('/employee-experience/document-retention'); }
  saveRetentionPolicy(input: HrisRetentionPolicy): Observable<HrisRetentionPolicy> {
    return this.http.put<Envelope<HrisRetentionPolicy>>(`${this.base}/employee-experience/document-retention`, input).pipe(map(unwrap));
  }
  recognitions(): Observable<HrisRecognition[]> { return this.get('/employee-experience/recognitions'); }
  createRecognition(input: { toEmployeeId: string; title: string; message: string; visibility: string }): Observable<unknown> { return this.post('/me/recognitions', input); }
  policyAcknowledgements(): Observable<Array<{ policyKey: string; version: string; acknowledgedAt: string }>> { return this.get('/me/policy-acknowledgements'); }
  acknowledgePolicy(input: { policyKey: string; version: string }): Observable<unknown> { return this.post('/me/policy-acknowledgements', input); }
  colleagues(): Observable<Array<{ id: string; fullName: string }>> { return this.get('/me/colleagues'); }
}
