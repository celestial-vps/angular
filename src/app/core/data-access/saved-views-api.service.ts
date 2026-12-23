import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export type SavedViewConfiguration = Record<string, unknown>;
export interface SavedView {
  id: string; resource: string; name: string; configuration: SavedViewConfiguration; isDefault: boolean; updatedAt?: string;
}

@Injectable({ providedIn: 'root' })
export class SavedViewsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/internal/saved-views';

  /** The API returns every view of the signed-in user, so the list is filtered by resource here. */
  list(resource: string): Observable<SavedView[]> {
    return this.http.get<SavedView[]>(this.baseUrl).pipe(map((views) => views.filter((view) => view.resource === resource)));
  }
  /** Saving an existing name for the same resource overwrites that view. */
  save(input: { resource: string; name: string; configuration: SavedViewConfiguration; isDefault: boolean }): Observable<SavedView> {
    return this.http.put<SavedView>(this.baseUrl, input);
  }
  remove(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }
}
