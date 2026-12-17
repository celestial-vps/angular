import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

interface ApiEnvelope<T> { message?: string; data: T; }
const unwrap = <T>(response: T | ApiEnvelope<T>): T =>
  typeof response === 'object' && response !== null && 'data' in response
    ? (response as ApiEnvelope<T>).data
    : response as T;

export interface NavigationMenuItem {
  menuKey: string;
  label: string;
  path: string;
  icon: string;
  allowRead?: boolean;
  allowCreate?: boolean;
  allowUpdate?: boolean;
  allowDelete?: boolean;
}

export interface NavigationMenuRoleAccess {
  roleCode: string;
  allowRead: boolean;
  allowCreate: boolean;
  allowUpdate: boolean;
  allowDelete: boolean;
}

export interface NavigationMenuGroup {
  groupKey: string;
  label: string;
  sortOrder: number;
  collapsible: boolean;
  items: NavigationMenuItem[];
}

export interface NavigationMenuCatalogItem extends NavigationMenuItem {
  active: boolean;
  groupKey: string;
  groupLabel: string;
  groupOrder: number;
  sortOrder: number;
  collapsible: boolean;
  roleAccess: NavigationMenuRoleAccess[];
}

@Injectable({ providedIn: 'root' })
export class NavigationMenuApiService {
  private readonly http = inject(HttpClient);

  getMyMenus(): Observable<NavigationMenuGroup[]> {
    return this.http.get<NavigationMenuGroup[] | ApiEnvelope<NavigationMenuGroup[]>>('/api/v1/navigation/me')
      .pipe(map(unwrap));
  }

  getCatalog(): Observable<NavigationMenuCatalogItem[]> {
    return this.http.get<NavigationMenuCatalogItem[] | ApiEnvelope<NavigationMenuCatalogItem[]>>('/api/v1/navigation/catalog')
      .pipe(map(unwrap));
  }

  saveRoleMenus(roleId: string, menuAssignments: Array<Omit<NavigationMenuRoleAccess, 'roleCode'> & { menuKey: string }>): Observable<unknown> {
    return this.http.put<unknown | ApiEnvelope<unknown>>(
      `/api/v1/navigation/roles/${roleId}`, { menuAssignments },
    ).pipe(map(unwrap));
  }
}
