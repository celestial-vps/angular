import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface NavigationMenuItem {
  menuKey: string;
  label: string;
  path: string;
  icon: string;
}

export interface NavigationMenuGroup {
  groupKey: string;
  label: string;
  sortOrder: number;
  collapsible: boolean;
  items: NavigationMenuItem[];
}

@Injectable({ providedIn: 'root' })
export class NavigationMenuApiService {
  private readonly http = inject(HttpClient);

  getMyMenus(): Observable<NavigationMenuGroup[]> {
    return this.http.get<NavigationMenuGroup[]>('/api/v1/navigation/me');
  }
}
