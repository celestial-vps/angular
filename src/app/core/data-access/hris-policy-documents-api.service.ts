import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

// These endpoints return database rows as-is, so field names are snake_case.
export interface ExpenseApprovalTier {
  id: string; min_amount: string | number; max_amount: string | number | null; approver_role: string; step: number; active: boolean;
}
export interface TravelPolicy {
  id: string; role_code: string | null; destination_region: string | null; daily_limit: string | number;
  requires_receipts: boolean; active: boolean; effective_from: string; effective_to: string | null;
}
export interface EmployeeTaxDocument {
  id: string; employee_id: string; employee_code: string; full_name: string; document_type: string;
  document_number: string | null; document_date: string | null; expires_at: string | null; storage_key: string | null; status: string;
}
export interface CompensationHistoryRow {
  id: string; employee_id: string; old_salary: string | number; new_salary: string | number;
  old_allowance: string | number; new_allowance: string | number; effective_date: string; reason: string; created_at: string;
}
export interface TeamLeaveBlock { id: string; branch_id: string | null; department: string | null; starts_on: string; ends_on: string; name: string; }
export interface LeaveCarryoverRule { id: string; leave_policy_id: string; policy_name: string; max_days: string | number; expiry_months: number; active: boolean; }
export type ReferenceResult = 'pending' | 'satisfactory' | 'concern' | 'unavailable';
export interface CandidateReference {
  id: string; candidate_id: string; reference_name: string; relationship: string; contact_note: string | null;
  result: ReferenceResult; checked_at: string | null; notes: string | null; created_at: string;
}

@Injectable({ providedIn: 'root' })
export class HrisPolicyDocumentsApiService {
  private readonly http = inject(HttpClient);
  private readonly hris = '/api/v1/hris';
  private readonly governance = '/api/v1/hris-governance';

  listExpenseApprovalTiers(): Observable<ExpenseApprovalTier[]> { return this.http.get<ExpenseApprovalTier[]>(`${this.hris}/expense-approval-tiers`); }
  saveExpenseApprovalTier(input: { minAmount: number; maxAmount: number | null; approverRole: string; step: number }): Observable<ExpenseApprovalTier> {
    return this.http.post<ExpenseApprovalTier>(`${this.hris}/expense-approval-tiers`, input);
  }

  listTravelPolicies(): Observable<TravelPolicy[]> { return this.http.get<TravelPolicy[]>(`${this.hris}/travel-policies`); }
  saveTravelPolicy(input: {
    roleCode: string | null; destinationRegion: string | null; dailyLimit: number; requiresReceipts: boolean; effectiveFrom: string; effectiveTo: string | null;
  }): Observable<TravelPolicy> { return this.http.post<TravelPolicy>(`${this.hris}/travel-policies`, input); }

  listTaxDocuments(employeeId?: string): Observable<EmployeeTaxDocument[]> {
    let params = new HttpParams();
    if (employeeId) params = params.set('employeeId', employeeId);
    return this.http.get<EmployeeTaxDocument[]>(`${this.hris}/tax-documents`, { params });
  }
  createTaxDocument(input: {
    employeeId: string; documentType: string; documentNumber: string | null; documentDate: string | null; expiresAt: string | null; storageKey: string | null;
  }): Observable<EmployeeTaxDocument> { return this.http.post<EmployeeTaxDocument>(`${this.hris}/tax-documents`, input); }

  getCompensationHistory(employeeId: string): Observable<CompensationHistoryRow[]> {
    return this.http.get<CompensationHistoryRow[]>(`${this.hris}/employees/${encodeURIComponent(employeeId)}/compensation-history`);
  }

  listTeamLeaveBlocks(from: string, to: string): Observable<TeamLeaveBlock[]> {
    return this.http.get<TeamLeaveBlock[]>(`${this.governance}/team-leave-blocks`, { params: new HttpParams().set('from', from).set('to', to) });
  }
  createTeamLeaveBlock(input: { branchId: string | null; department: string | null; startsOn: string; endsOn: string; name: string }): Observable<TeamLeaveBlock> {
    return this.http.post<TeamLeaveBlock>(`${this.governance}/team-leave-blocks`, input);
  }

  listLeaveCarryoverRules(): Observable<LeaveCarryoverRule[]> { return this.http.get<LeaveCarryoverRule[]>(`${this.governance}/leave-carryover-rules`); }
  saveLeaveCarryoverRule(input: { leavePolicyId: string; maxDays: number; expiryMonths: number }): Observable<LeaveCarryoverRule> {
    return this.http.put<LeaveCarryoverRule>(`${this.governance}/leave-carryover-rules`, input);
  }

  saveOfferTemplate(input: { code: string; name: string; body: string; fields: string[] }): Observable<{ id: string; code: string; name: string }> {
    return this.http.post<{ id: string; code: string; name: string }>(`${this.governance}/recruitment/offer-templates`, input);
  }

  listCandidateReferences(candidateId: string): Observable<CandidateReference[]> {
    return this.http.get<CandidateReference[]>(`${this.governance}/candidates/${encodeURIComponent(candidateId)}/references`);
  }
  createCandidateReference(input: {
    candidateId: string; referenceName: string; relationship: string; contactNote: string | null; notes: string | null; result: ReferenceResult;
  }): Observable<CandidateReference> { return this.http.post<CandidateReference>(`${this.governance}/candidate-references`, input); }
}
