import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  SupportKnowledgeArticle,
  SupportKnowledgePage,
  SupportKnowledgeStatus,
} from '../../shared/models/support-knowledge.models';

interface ApiResponse<T> {
  data: T;
}

@Injectable({ providedIn: 'root' })
export class SupportKnowledgeApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/support/knowledge';

  list(search = '', status: 'all' | SupportKnowledgeStatus = 'all'): Observable<SupportKnowledgePage> {
    const params = new HttpParams()
      .set('page', 1)
      .set('limit', 100)
      .set('search', search)
      .set('status', status);
    return this.http.get<SupportKnowledgePage>(`${this.baseUrl}/articles`, { params });
  }

  categories(): Observable<string[]> {
    return this.http.get<ApiResponse<string[]>>(`${this.baseUrl}/categories`)
      .pipe(map((response) => response.data));
  }

  get(id: string): Observable<SupportKnowledgeArticle> {
    return this.http.get<ApiResponse<SupportKnowledgeArticle>>(`${this.baseUrl}/articles/${id}`)
      .pipe(map((response) => response.data));
  }

  create(input: SupportKnowledgeDraft): Observable<SupportKnowledgeArticle> {
    return this.http.post<ApiResponse<SupportKnowledgeArticle>>(`${this.baseUrl}/articles`, input)
      .pipe(map((response) => response.data));
  }

  update(id: string, input: Partial<SupportKnowledgeDraft>): Observable<SupportKnowledgeArticle> {
    return this.http.patch<ApiResponse<SupportKnowledgeArticle>>(`${this.baseUrl}/articles/${id}`, input)
      .pipe(map((response) => response.data));
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/articles/${id}`);
  }
}

export interface SupportKnowledgeDraft {
  title: string;
  summary: string;
  content: string;
  category: string;
  tags: string[];
  status: SupportKnowledgeStatus;
}
