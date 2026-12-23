import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { StoreBranch } from '../../shared/models/branch.models';

export interface BranchFeatureFlag {
  id: string; branchId: string; branchCode?: string; branchName?: string;
  featureKey: string; enabled: boolean; rolloutPercent: number; notes: string | null; updatedAt: string;
}
export interface SchemaDriftReport { checkedAt: string; pending: string[]; appliedWithoutFile: string[]; fileCount: number; appliedCount: number; }

export interface FeatureFlagEvaluation { branchId: string; featureKey: string; enabled: boolean; rolloutPercent: number; bucket?: number; }
export interface ApiCatalogParameter { name: string; in: string; required?: boolean; schema?: { type?: string; format?: string; pattern?: string }; }
export interface ApiCatalogOperation {
  summary: string; 'x-permissions'?: string[]; parameters?: ApiCatalogParameter[];
  requestBody?: { required?: boolean; content?: Record<string, { example?: unknown; schema?: { $ref?: string } }> };
  responses?: Record<string, { description: string }>;
}
export interface ApiCatalogDocument {
  openapi: string; info: { title: string; version: string; description: string };
  components?: { schemas?: Record<string, unknown> };
  paths: Record<string, Record<string, ApiCatalogOperation>>;
}
@Injectable({ providedIn: 'root' })
export class PlatformGovernanceApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/platform';
  listFeatureFlags(): Observable<BranchFeatureFlag[]> { return this.http.get<BranchFeatureFlag[]>(`${this.baseUrl}/feature-flags`); }
  setFeatureFlag(input: { branchId: string; featureKey: string; enabled: boolean; rolloutPercent: number; notes: string }): Observable<BranchFeatureFlag> {
    return this.http.put<BranchFeatureFlag>(`${this.baseUrl}/feature-flags`, input);
  }
  getSchemaDrift(): Observable<SchemaDriftReport> { return this.http.get<SchemaDriftReport>(`${this.baseUrl}/schema-drift`); }
  getApiCatalog(): Observable<ApiCatalogDocument> { return this.http.get<ApiCatalogDocument>(`${this.baseUrl}/api-catalog`); }
  evaluateFeatureFlag(input: { branchId: string; featureKey: string }): Observable<FeatureFlagEvaluation> {
    return this.http.post<FeatureFlagEvaluation>(`${this.baseUrl}/feature-flags/evaluate`, input);
  }
}
