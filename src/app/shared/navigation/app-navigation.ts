import { AfterViewInit, Component, computed, ElementRef, EventEmitter, inject, OnInit, Output, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { UiButtonDirective } from '../ui/button/ui-button.directive';
import { BranchSelectionService } from '../../core/state/branch-selection.service';
import { NavigationMenuApiService, NavigationMenuGroup } from '../../core/data-access/navigation-menu-api.service';
import { ADMIN_NAVIGATION_GROUPS, withOperationalRegisters } from './admin-navigation-groups';

const SIDEBAR_STATE_KEY = 'retail-pos.sidebar-state.v1';
interface SidebarState { expandedGroups: Record<string, boolean | undefined>; scrollTop: number; }
function readSidebarState(): SidebarState | null {
  try {
    const value = sessionStorage.getItem(SIDEBAR_STATE_KEY);
    return value ? JSON.parse(value) as SidebarState : null;
  } catch { return null; }
}

@Component({
  imports: [FormsModule, RouterLink, RouterLinkActive, UiButtonDirective],
  selector: 'app-navigation',
  template: `
    <aside class="sidebar" #sidebar (scroll)="rememberSidebarScroll($event)">
      <a class="brand" routerLink="/" aria-label="Beranda Kasir POS">
        <span class="brand-mark">K</span>
        <span>KASIR<span class="brand-dot">.</span></span>
      </a>
      <div class="store-switcher">
        @if (auth.user()?.role === 'admin') {
          <select [ngModel]="branchSelection.selectedBranchId() ?? ''" (ngModelChange)="selectBranch($event)" aria-label="Pilih cabang laporan">
            <option value="">Semua cabang yang diizinkan</option>
            @for (branch of branchSelection.branches(); track branch.id) {
              <option [value]="branch.id">{{ branch.name }}</option>
            }
          </select>
        }
        <span class="store-avatar">T</span>
        <span class="store-info"><strong>{{ branchSelection.selectedBranch()?.name ?? 'Semua cabang' }}</strong><small>Laporan dan data cabang</small></span>
        <span class="chevron">⌄</span>
      </div>

      <span class="nav-label">MENU UTAMA</span>
      <nav class="side-nav" aria-label="Navigasi utama">
        @if (auth.user()?.role === 'supplier') {
          <a class="nav-item" routerLink="/supplier/orders" routerLinkActive="nav-item-active" ariaCurrentWhenActive="page" title="Pesanan Pembelian">
            <span class="nav-icon">↙</span><span>Pesanan Pembelian</span><span class="nav-active-mark"></span>
          </a>
        } @else {
          <a
            class="nav-item"
            routerLink="/"
            routerLinkActive="nav-item-active"
            [routerLinkActiveOptions]="{ exact: true }"
            ariaCurrentWhenActive="page"
            title="Sales"
          >
            <span class="nav-icon">▦</span><span>Sales</span><span class="nav-active-mark"></span>
          </a>
        }
        <a class="nav-item nav-item-muted" routerLink="/chat" routerLinkActive="nav-item-active" ariaCurrentWhenActive="page" title="Chat">
          <span class="nav-icon">◉</span><span>Chat</span><span class="nav-active-mark"></span>
        </a>
        <a class="nav-item nav-item-muted" routerLink="/notifications" routerLinkActive="nav-item-active">
          <span class="nav-icon">♧</span><span>Notifikasi</span><span class="nav-active-mark"></span>
        </a>
        @if (auth.user()?.role !== 'admin' && auth.user()?.role !== 'supplier') {
          @for (group of roleNavigationGroups(); track group.groupKey) {
            @if (group.groupKey !== 'main') {
              <span class="nav-label">{{ group.label }}</span>
              @for (item of group.items; track item.menuKey) {
                <a class="nav-item nav-item-muted" [routerLink]="item.path" routerLinkActive="nav-item-active"
                  [routerLinkActiveOptions]="{ exact: true }" [title]="item.label">
                  <span class="nav-icon">{{ item.icon }}</span><span>{{ item.label }}</span><span class="nav-active-mark"></span>
                </a>
              }
            }
          }
        }
        @if (auth.user() && auth.user()?.role !== 'admin' && auth.user()?.role !== 'customer' && auth.user()?.role !== 'supplier') {
          <a class="nav-item nav-item-muted" routerLink="/my-hr/attendance" routerLinkActive="nav-item-active">
            <span class="nav-icon">◷</span><span>HR Saya</span><span class="nav-active-mark"></span>
          </a>
        }
        @if (auth.user()?.role !== 'admin' && hasPermission('branch.dashboard.view')) {
          <a class="nav-item nav-item-muted" routerLink="/branch-dashboard" routerLinkActive="nav-item-active">
            <span class="nav-icon">▦</span><span>Dashboard Cabang</span><span class="nav-active-mark"></span>
          </a>
        }
        @if (auth.user()?.role !== 'admin' && hasAnyPermission('inventory.approvals.view', 'inventory.approvals.decide')) {
          <a class="nav-item nav-item-muted" routerLink="/inventory-approvals" routerLinkActive="nav-item-active">
            <span class="nav-icon">P</span><span>Persetujuan Stok</span><span class="nav-active-mark"></span>
          </a>
        }
        @if (auth.user()?.role === 'admin') {
          @for (group of adminNavigationGroups(); track group.id) {
            <button
              type="button"
              class="nav-group-toggle"
              [attr.aria-expanded]="isGroupExpanded(group.id)"
              [attr.aria-controls]="'navigation-' + group.id"
              [attr.aria-label]="'Toggle ' + group.label"
              [title]="group.label"
              (click)="toggleGroup(group.id)"
            >
              <span>{{ group.label }}</span>
              <span class="nav-group-compact" aria-hidden="true">{{ group.label.charAt(0) }}</span>
              <span aria-hidden="true">{{ isGroupExpanded(group.id) ? '⌃' : '⌄' }}</span>
            </button>
            <nav
              class="side-nav"
              [attr.aria-label]="group.label"
              [id]="'navigation-' + group.id"
              [hidden]="!isGroupExpanded(group.id)"
            >
              @for (item of group.items; track item.path) {
                <a
                  class="nav-item nav-item-muted"
                  [routerLink]="item.path"
                  routerLinkActive="nav-item-active"
                  [routerLinkActiveOptions]="{ exact: true }"
                  ariaCurrentWhenActive="page"
                  [title]="item.label"
                >
                  <span class="nav-icon">{{ item.icon }}</span>
                  <span>{{ item.label }}</span>
                  <span class="nav-active-mark"></span>
                </a>
              }
            </nav>
          }
        }
      </nav>

      <div class="sidebar-spacer"></div>
      <a class="nav-item nav-item-muted account-security-link" routerLink="/account/security" routerLinkActive="nav-item-active">
        <span class="nav-icon">◇</span><span>Keamanan Akun</span><span class="nav-active-mark"></span>
      </a>
      <div class="support-card">
        <span class="support-icon">✳</span>
        <strong>Butuh bantuan?</strong>
        <p>Tim kami siap membantu tokomu.</p>
        <a class="support-link" routerLink="/support">Buka tiket dukungan <span>→</span></a>
      </div>
      <button class="profile-button" type="button" (click)="logout.emit()" title="Keluar">
        <span class="profile-avatar">{{ initials(auth.user()?.name ?? 'K') }}</span>
        <span class="profile-info">
          <strong>{{ auth.user()?.name }}</strong>
          <small>
            {{
              auth.user()?.role === 'admin'
                ? 'Administrator'
                : auth.user()?.role === 'salesman'
                  ? 'Salesman'
                  : auth.user()?.role === 'customer'
                    ? 'Customer'
                    : auth.user()?.role === 'supplier'
                      ? 'Supplier'
                      : 'Kasir'
            }}
          </small>
        </span>
        <span class="profile-menu" aria-hidden="true">⋯</span>
      </button>
    </aside>
  `,
})
export class AppNavigation implements OnInit, AfterViewInit {
  protected readonly auth = inject(AuthService);
  protected readonly branchSelection = inject(BranchSelectionService);
  private readonly navigationApi = inject(NavigationMenuApiService);
  protected readonly roleNavigationGroups = signal<NavigationMenuGroup[]>([]);
  private readonly router = inject(Router);
  /** Role menus of the administrator; only the operational register modules are taken from them. */
  private readonly adminMenuGroups = signal<NavigationMenuGroup[]>([]);
  protected readonly adminNavigationGroups = computed(() => withOperationalRegisters(ADMIN_NAVIGATION_GROUPS, this.adminMenuGroups()));
  private readonly savedSidebarState = readSidebarState();
  @ViewChild('sidebar') private sidebarElement?: ElementRef<HTMLElement>;
  protected readonly expandedGroups = signal<Record<string, boolean | undefined>>(
    Object.fromEntries(ADMIN_NAVIGATION_GROUPS.map((group) => [
      group.id,
      this.savedSidebarState?.expandedGroups?.[group.id] ??
        // undefined (not false) lets isGroupExpanded also look at operational modules added later.
        (group.items.some(({ path }) => this.router.url === path || this.router.url.startsWith(`${path}/`)) || undefined),
    ])),
  );

  @Output() readonly logout = new EventEmitter<void>();

  ngOnInit(): void {
    if (this.auth.user()?.role === 'admin') {
      this.branchSelection.load();
      this.navigationApi.getMyMenus().subscribe({ next: (groups) => this.adminMenuGroups.set(groups), error: () => undefined });
    } else {
      this.auth.loadPermissions().subscribe({ error: () => undefined });
      if (this.auth.user()?.role !== 'supplier') {
        this.navigationApi.getMyMenus().subscribe({ next: (groups) => this.roleNavigationGroups.set(groups), error: () => undefined });
      }
    }
  }

  ngAfterViewInit(): void {
    const scrollTop = this.savedSidebarState?.scrollTop ?? 0;
    if (scrollTop > 0) requestAnimationFrame(() => {
      if (this.sidebarElement) this.sidebarElement.nativeElement.scrollTop = scrollTop;
    });
  }

  protected hasPermission(permission: string): boolean {
    return this.auth.permissions()?.includes(permission) ?? false;
  }

  protected hasAnyPermission(...permissions: string[]): boolean {
    const granted = this.auth.permissions() ?? [];
    return permissions.some((permission) => granted.includes(permission));
  }

  protected selectBranch(branchId: string): void {
    this.branchSelection.select(branchId || null);
  }

  protected isGroupExpanded(groupId: string): boolean {
    const remembered = this.expandedGroups()[groupId];
    if (remembered !== undefined) return remembered;
    // Groups added from the role menus start open only when they contain the current page.
    const group = this.adminNavigationGroups().find((candidate) => candidate.id === groupId);
    return group?.items.some(({ path }) => this.router.url === path || this.router.url.startsWith(`${path}/`)) ?? false;
  }

  protected toggleGroup(groupId: string): void {
    const expanded = this.isGroupExpanded(groupId);
    this.expandedGroups.update((groups) => ({ ...groups, [groupId]: !expanded }));
    this.saveSidebarState(this.sidebarElement?.nativeElement.scrollTop ?? this.savedSidebarState?.scrollTop ?? 0);
  }

  protected rememberSidebarScroll(event: Event): void {
    this.saveSidebarState((event.currentTarget as HTMLElement).scrollTop);
  }

  private saveSidebarState(scrollTop: number): void {
    try {
      sessionStorage.setItem(SIDEBAR_STATE_KEY, JSON.stringify({ expandedGroups: this.expandedGroups(), scrollTop }));
    } catch { /* Session storage may be disabled. */ }
  }

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toLocaleUpperCase('id-ID');
  }
}
