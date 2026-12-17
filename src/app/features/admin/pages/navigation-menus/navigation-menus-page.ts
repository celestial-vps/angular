import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { NavigationMenuApiService, NavigationMenuCatalogItem } from '../../../../core/data-access/navigation-menu-api.service';
import { UserRole } from '../../../../shared/models/identity.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';

@Component({
  selector: 'app-navigation-menus-page',
  imports: [FormsModule, UiAdminShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-admin-shell title="Menu per Role" eyebrow="PENGATURAN AKSES" roleLabel="Admin" (logout)="logout()"
      description="Pilih menu yang tampil untuk setiap role. Perubahan disimpan untuk semua pengguna dengan role tersebut.">
      <section class="admin-section">
        @if (error()) { <p role="alert" class="admin-alert admin-alert-error">{{ error() }}</p> }
        @if (success()) { <p role="status" class="admin-alert admin-alert-success">{{ success() }}</p> }
        <label for="role-select"><strong>Pilih role</strong></label>
        <select id="role-select" [ngModel]="selectedRoleId()" (ngModelChange)="selectRole($event)">
          @for (role of roles(); track role.id) { <option [value]="role.id">{{ role.name }} ({{ role.code }})</option> }
        </select>
        @if (selectedRole()?.code === 'admin') {
          <p>Administrator selalu memiliki akses penuh; assignment menu tidak dapat dibatasi dari halaman ini.</p>
        } @else {
          <div class="menu-role-groups">
            @for (group of groups(); track group.key) {
              <fieldset>
                <legend>{{ group.label }}</legend>
                @for (item of group.items; track item.menuKey) {
                  <div class="menu-role-item">
                    <strong>{{ item.label }}</strong><small>{{ item.path }}</small>
                    <div class="menu-access-flags">
                      <label><input type="checkbox" [checked]="accessDraft()[item.menuKey]?.allowRead ?? false" (change)="setAccess(item.menuKey, 'allowRead', $any($event.target).checked)" /> Read</label>
                      <label><input type="checkbox" [checked]="accessDraft()[item.menuKey]?.allowCreate ?? false" (change)="setAccess(item.menuKey, 'allowCreate', $any($event.target).checked)" /> Create</label>
                      <label><input type="checkbox" [checked]="accessDraft()[item.menuKey]?.allowUpdate ?? false" (change)="setAccess(item.menuKey, 'allowUpdate', $any($event.target).checked)" /> Update</label>
                      <label><input type="checkbox" [checked]="accessDraft()[item.menuKey]?.allowDelete ?? false" (change)="setAccess(item.menuKey, 'allowDelete', $any($event.target).checked)" /> Delete</label>
                    </div>
                  </div>
                }
              </fieldset>
            }
          </div>
          <button type="button" class="admin-primary-button" [disabled]="saving() || !selectedRole()" (click)="save()">
            {{ saving() ? 'Menyimpan…' : 'Simpan menu role' }}
          </button>
        }
      </section>
    </app-admin-shell>
  `,
  styles: [`
    .menu-role-groups { display:grid; grid-template-columns:repeat(auto-fit,minmax(270px,1fr)); gap:16px; margin:20px 0; }
    fieldset { border:1px solid #dbe2ea; border-radius:12px; padding:12px; }
    legend { font-weight:700; padding:0 6px; }
    .menu-role-item { display:grid; grid-template-columns:1fr; gap:6px; padding:10px 2px; }
    .menu-role-item small { color:#64748b; overflow-wrap:anywhere; }
    .menu-access-flags { display:flex; flex-wrap:wrap; gap:12px; font-size:13px; }
    select { display:block; margin-top:8px; min-width:260px; padding:8px; }
    .admin-primary-button { padding:10px 16px; border:0; border-radius:8px; cursor:pointer; }
  `],
})
export class NavigationMenusPage implements OnInit {
  private readonly rolesApi = inject(PosApiService);
  private readonly menusApi = inject(NavigationMenuApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly roles = signal<UserRole[]>([]);
  protected readonly catalog = signal<NavigationMenuCatalogItem[]>([]);
  protected readonly selectedRoleId = signal('');
  protected readonly accessDraft = signal<Record<string, MenuAccessDraft>>({});
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly selectedRole = computed(() => this.roles().find((role) => role.id === this.selectedRoleId()));
  protected readonly groups = computed(() => {
    const groups = new Map<string, { key: string; label: string; items: NavigationMenuCatalogItem[] }>();
    for (const item of this.catalog().filter((entry) => entry.active)) {
      const group = groups.get(item.groupKey) ?? { key: item.groupKey, label: item.groupLabel, items: [] };
      group.items.push(item);
      groups.set(item.groupKey, group);
    }
    return [...groups.values()];
  });

  ngOnInit(): void {
    this.rolesApi.getUserRoles().subscribe({
      next: (roles) => { this.roles.set(roles); const first = roles.find((role) => role.code !== 'admin') ?? roles[0]; if (first) this.selectRole(first.id); },
      error: () => this.error.set('Daftar role gagal dimuat.'),
    });
    this.menusApi.getCatalog().subscribe({
      next: (items) => { this.catalog.set(items); if (this.selectedRoleId()) this.selectRole(this.selectedRoleId()); },
      error: () => this.error.set('Katalog menu gagal dimuat. Jalankan seed katalog menu terlebih dahulu.'),
    });
  }

  protected selectRole(roleId: string): void {
    this.selectedRoleId.set(roleId);
    const role = this.roles().find((item) => item.id === roleId);
    const draft: Record<string, MenuAccessDraft> = {};
    for (const item of this.catalog()) {
      const assignment = item.roleAccess.find((access) => access.roleCode === role?.code);
      if (assignment) draft[item.menuKey] = {
        allowRead: assignment.allowRead, allowCreate: assignment.allowCreate,
        allowUpdate: assignment.allowUpdate, allowDelete: assignment.allowDelete,
      };
    }
    this.accessDraft.set(draft);
    this.success.set('');
  }

  protected setAccess(menuKey: string, field: keyof MenuAccessDraft, allowed: boolean): void {
    this.accessDraft.update((draft) => ({
      ...draft,
      [menuKey]: { ...(draft[menuKey] ?? emptyMenuAccess()), [field]: allowed },
    }));
  }

  protected save(): void {
    const role = this.selectedRole();
    if (!role || role.code === 'admin') return;
    this.saving.set(true); this.error.set(''); this.success.set('');
    const menuAssignments = Object.entries(this.accessDraft())
      .filter(([, access]) => Object.values(access).some(Boolean))
      .map(([menuKey, access]) => ({ menuKey, ...access }));
    this.menusApi.saveRoleMenus(role.id, menuAssignments).subscribe({
      next: () => {
        this.catalog.update((items) => items.map((item) => ({
          ...item,
          roleAccess: [
            ...item.roleAccess.filter((access) => access.roleCode !== role.code),
            ...(this.accessDraft()[item.menuKey] && Object.values(this.accessDraft()[item.menuKey]).some(Boolean)
              ? [{ roleCode: role.code, ...this.accessDraft()[item.menuKey] }]
              : []),
          ],
        })));
        this.success.set(`Menu untuk role ${role.name} berhasil disimpan.`); this.saving.set(false);
      },
      error: () => { this.error.set('Menu role gagal disimpan.'); this.saving.set(false); },
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }
}

interface MenuAccessDraft {
  allowRead: boolean;
  allowCreate: boolean;
  allowUpdate: boolean;
  allowDelete: boolean;
}

const emptyMenuAccess = (): MenuAccessDraft => ({
  allowRead: false, allowCreate: false, allowUpdate: false, allowDelete: false,
});
