import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { StoreBranch } from '../../shared/models/branch.models';

export interface BranchFeatureFlag {
  id: string; branchId: string; branchCode?: string; branchName?: string;
  featureKey: string; enabled: boolean; rolloutPercent: number; notes: string | null; updatedAt: string;
}
export interface SchemaDriftReport { checkedAt: string; pending: string[]; appliedWithoutFile: string[]; fileCount: number; appliedCount: number; }

@Injectable({ providedIn: 'root' })
export class PlatformGovernanceApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/platform';
  listFeatureFlags(): Observable<BranchFeatureFlag[]> { return this.http.get<BranchFeatureFlag[]>(`${this.baseUrl}/feature-flags`); }
  setFeatureFlag(input: { branchId: string; featureKey: string; enabled: boolean; rolloutPercent: number; notes: string }): Observable<BranchFeatureFlag> {
    return this.http.put<BranchFeatureFlag>(`${this.baseUrl}/feature-flags`, input);
  }
  getSchemaDrift(): Observable<SchemaDriftReport> { return this.http.get<SchemaDriftReport>(`${this.baseUrl}/schema-drift`); }
}
