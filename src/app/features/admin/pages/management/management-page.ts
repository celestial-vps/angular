import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { BranchApiService } from '../../../../core/data-access/branch-api.service';
import { StoreBranch } from '../../../../shared/models/branch.models';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { BranchPermissionAction, User, UserBranchAccessHistory, UserCreateRequest, UserRole } from '../../../../shared/models/identity.models';
import { AppNavigation } from '../../../../shared/navigation/app-navigation';
import { UiAlert } from '../../../../shared/ui/alert/ui-alert';
import { UiBadge } from '../../../../shared/ui/badge/ui-badge';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiButtonDirective } from '../../../../shared/ui/button/ui-button.directive';
import { UiControl } from '../../../../shared/ui/control/ui-control';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { UiSearchField } from '../../../../shared/ui/search-field/ui-search-field';
import { UiSortHeader } from '../../../../shared/ui/sort-header/ui-sort-header';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { SortDirection } from '../../../../shared/models/sort.models';
import { sortRows } from '../../../../shared/utils/sort-rows';

interface UserForm {
  name: string;
  email: string;
  password: string;
  role: string;
  phone: string;
  employeeCode: string;
  territory: string;
  commissionRate: number | null;
  maxTransactionAmount: number | null;
  branchIds: string[];
  branchActions: Record<string, BranchPermissionAction[]>;
  changeReason: string;
}

interface RoleForm {
  code: string;
  name: string;
}

type RolePermission =
  | 'inventory.approvals.view'
  | 'inventory.approvals.decide'
  | 'branch.dashboard.view'
  | 'branch.daily-close.close';

type AdminSection = 'users' | 'salesmen' | 'roles';

const rolePermissionOptions: { value: RolePermission; label: string }[] = [
  { value: 'inventory.approvals.view', label: 'Melihat approval stok' },
  { value: 'inventory.approvals.decide', label: 'Menyetujui/menolak approval stok' },
  { value: 'branch.dashboard.view', label: 'Melihat dashboard cabang yang ditugaskan' },
  { value: 'branch.daily-close.close', label: 'Menutup operasional harian cabang' },
];
const branchActionOptions: { value: BranchPermissionAction; label: string }[] = [
  { value: 'view', label: 'Melihat' },
  { value: 'approve', label: 'Menyetujui' },
  { value: 'change', label: 'Mengubah' },
  { value: 'export', label: 'Mengekspor' },
];
const allBranchActions: BranchPermissionAction[] = ['view', 'approve', 'change', 'export'];

const sectionContent: Record<AdminSection, { title: string; description: string }> = {
  users: {
    title: 'Pengguna',
    description: 'Kelola akun pengguna dan akses toko.',
  },
  salesmen: {
    title: 'Salesman',
    description: 'Kelola akun salesman yang menangani customer.',
  },
  roles: {
    title: 'Role',
    description: 'Kelola role, hak akses tugas, dan nama tampilannya.',
  },
};

function readAdminSection(route: ActivatedRoute): AdminSection {
  const section = route.snapshot.data['section'];
  if (section === 'users' || section === 'salesmen' || section === 'roles') return section;
  throw new Error('Admin section route data is missing or invalid.');
}

const emptyUser = (role = 'cashier'): UserForm => ({
  name: '',
  email: '',
  password: '',
  role,
  phone: '',
  employeeCode: '',
  territory: '',
  commissionRate: null,
  maxTransactionAmount: null,
  branchIds: [],
  branchActions: {},
  changeReason: '',
});

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppNavigation,
    DatePipe,
    FormsModule,
    UiAlert,
    UiBadge,
    UiButton,
    UiButtonDirective,
    UiControl,
    UiFormField,
    UiPagination,
    UiSearchField,
    UiSortHeader,
    UiSpinner,
  ],
  selector: 'app-management-page',
  templateUrl: './management-page.html',
})
export class ManagementPage implements OnDestroy, OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(POS_REPOSITORY);
  private readonly branchApi = inject(BranchApiService);
  private readonly router = inject(Router);
  protected readonly section = readAdminSection(inject(ActivatedRoute));
  protected readonly pageTitle = sectionContent[this.section].title;
  protected readonly pageDescription = sectionContent[this.section].description;

  protected readonly users = signal<User[]>([]);
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly userRoles = signal<UserRole[]>([]);
  protected readonly roleNameDrafts = signal<Record<string, string>>({});
  protected readonly rolePermissionDrafts = signal<Record<string, string[]>>({});
  protected readonly roleChangeReasonDrafts = signal<Record<string, string>>({});
  protected readonly rolePermissionOptions = rolePermissionOptions;
  protected readonly roleForm = signal<RoleForm>({ code: '', name: '' });
  protected readonly userForm = signal<UserForm>(
    emptyUser(this.section === 'salesmen' ? 'salesman' : 'cashier'),
  );
  protected readonly salesmanImagePreview = signal<string | null>(null);
  protected readonly selectedSalesmanImage = signal<File | null>(null);
  protected readonly currentSalesmanImageUrl = signal<string | null>(null);
  protected readonly userSearch = signal('');
  protected readonly userPage = signal(1);
  protected readonly userPageSize = 5;
  protected readonly userTotal = signal(0);
  protected readonly userSortBy = signal<keyof User>('name');
  protected readonly userSortOrder = signal<SortDirection>('asc');
  protected readonly userPageCount = computed(() =>
    Math.max(1, Math.ceil(this.userTotal() / this.userPageSize)),
  );
  protected readonly roleSearch = signal('');
  protected readonly rolePage = signal(1);
  protected readonly rolePageSize = 5;
  protected readonly roleSortBy = signal<keyof UserRole>('code');
  protected readonly roleSortOrder = signal<SortDirection>('asc');
  protected readonly filteredUsers = computed(() => {
    const query = this.userSearch().trim().toLocaleLowerCase('id-ID');
    return this.users().filter(
      (user) =>
        !query ||
        [user.name, user.email, this.roleLabel(user.role)].some((value) =>
          value.toLocaleLowerCase('id-ID').includes(query),
        ),
    );
  });
  protected readonly filteredRoles = computed(() => {
    const query = this.roleSearch().trim().toLocaleLowerCase('id-ID');
    return this.userRoles().filter(
      (role) =>
        !query ||
        [role.name, role.code].some((value) => value.toLocaleLowerCase('id-ID').includes(query)),
    );
  });
  protected readonly sortedRoles = computed(() =>
    sortRows(this.filteredRoles(), this.roleSortBy(), this.roleSortOrder()),
  );
  protected readonly paginatedRoles = computed(() => {
    const start = (this.rolePage() - 1) * this.rolePageSize;
    return this.sortedRoles().slice(start, start + this.rolePageSize);
  });
  protected readonly rolePageCount = computed(() =>
    Math.max(1, Math.ceil(this.filteredRoles().length / this.rolePageSize)),
  );
  protected readonly activeUserRoles = computed(() =>
    this.userRoles().filter((role) => role.active),
  );
  protected readonly loadingRoles = signal(false);
  protected readonly loadingUsers = signal(false);
  protected readonly loadingBranches = signal(false);
  protected readonly savingUser = signal(false);
  protected readonly savingRoleId = signal<string | null>(null);
  protected readonly savingNewRole = signal(false);
  protected readonly editingUserId = signal<string | null>(null);
  protected readonly deactivatingUserId = signal<string | null>(null);
  protected readonly branchHistory = signal<UserBranchAccessHistory[] | null>(null);
  protected readonly branchHistoryUser = signal<User | null>(null);
  protected readonly loadingBranchHistory = signal(false);
  private readonly initialUserBranchIds = signal<string[]>([]);
  private readonly initialBranchPolicy = signal('');
  protected readonly branchActionOptions = branchActionOptions;
  protected readonly accessResetUser = signal<User | null>(null);
  protected readonly accessResetPassword = signal('');
  protected readonly restoreAccessAccount = signal(false);
  protected readonly resettingAccess = signal(false);
  protected readonly deactivatingRoleId = signal<string | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  private readonly selectedImageObjectUrl = signal<string | null>(null);

  ngOnInit(): void {
    if (this.section === 'users' || this.section === 'salesmen' || this.section === 'roles')
      this.loadUserRoles();
    if (this.section === 'users' || this.section === 'salesmen') this.loadUsers();
    if (this.section === 'users' || this.section === 'salesmen') this.loadBranches();
  }

  ngOnDestroy(): void {
    this.revokeSelectedImageObjectUrl();
  }

  protected loadUserRoles(): void {
    this.loadingRoles.set(true);
    this.api.getUserRoles().subscribe({
      next: (roles) => {
        this.userRoles.set(roles);
        this.rolePage.set(1);
        this.roleNameDrafts.set(Object.fromEntries(roles.map((role) => [role.id, role.name])));
        this.rolePermissionDrafts.set(
          Object.fromEntries(roles.map((role) => [role.id, role.permissions ?? []])),
        );
        this.roleChangeReasonDrafts.set(Object.fromEntries(roles.map((role) => [role.id, ''])));
        if (
          !roles.some((role) => role.active && this.formRole(role.code) === this.userForm().role)
        ) {
          const defaultRole =
            roles.find((role) => role.active && role.code === 'kasir') ??
            roles.find((role) => role.active);
          if (defaultRole) this.updateUserField('role', this.formRole(defaultRole.code));
        }
        this.loadingRoles.set(false);
      },
      error: (error: unknown) => {
        this.setError(error, 'Daftar role gagal dimuat.');
        this.loadingRoles.set(false);
      },
    });
  }

  protected searchRoles(search: string): void {
    this.roleSearch.set(search);
    this.rolePage.set(1);
  }

  protected setRolePage(page: number): void {
    if (page < 1 || page > this.rolePageCount() || page === this.rolePage()) return;
    this.rolePage.set(page);
  }

  protected sortRoles(field: keyof UserRole): void {
    this.roleSortOrder.set(
      this.roleSortBy() === field && this.roleSortOrder() === 'asc' ? 'desc' : 'asc',
    );
    this.roleSortBy.set(field);
    this.rolePage.set(1);
  }

  protected loadUsers(): void {
    this.loadingUsers.set(true);
    const request = this.section === 'salesmen'
      ? this.api.getSalesmen({
          page: this.userPage(),
          limit: this.userPageSize,
          search: this.userSearch(),
          sortBy: this.userSortBy(),
          sortOrder: this.userSortOrder(),
        })
      : this.api.getUsers({
          page: this.userPage(),
          limit: this.userPageSize,
          search: this.userSearch(),
          sortBy: this.userSortBy(),
          sortOrder: this.userSortOrder(),
        });
    request.subscribe({
      next: (page) => {
        this.users.set(page.data);
        this.userTotal.set(page.pagination.total);
        this.loadingUsers.set(false);
      },
      error: (error: unknown) => {
        this.setError(error, 'Daftar pengguna gagal dimuat.');
        this.loadingUsers.set(false);
      },
    });
  }

  private loadBranches(): void {
    this.loadingBranches.set(true);
    this.branchApi.list().subscribe({
      next: (branches) => {
        const activeBranches = branches.filter((branch) => branch.active);
        this.branches.set(activeBranches);
        if (!this.editingUserId() && !this.userForm().branchIds.length && activeBranches.length) {
          this.userForm.update((form) => ({ ...form, branchIds: [activeBranches[0].id] }));
        }
        this.loadingBranches.set(false);
      },
      error: (error: unknown) => {
        this.setError(error, 'Daftar cabang gagal dimuat.');
        this.loadingBranches.set(false);
      },
    });
  }

  protected searchUsers(search: string): void {
    this.userSearch.set(search);
    this.userPage.set(1);
    this.loadUsers();
  }

  protected setUserPage(page: number): void {
    if (page < 1 || page > this.userPageCount() || page === this.userPage()) return;
    this.userPage.set(page);
    this.loadUsers();
  }

  protected sortUsers(field: keyof User): void {
    this.userSortOrder.set(
      this.userSortBy() === field && this.userSortOrder() === 'asc' ? 'desc' : 'asc',
    );
    this.userSortBy.set(field);
    this.userPage.set(1);
    this.loadUsers();
  }

  updateUserField<K extends keyof UserForm>(field: K, value: UserForm[K]): void {
    this.userForm.update((form) => ({ ...form, [field]: value }));
  }

  protected editUser(user: User): void {
    this.clearSelectedSalesmanImage();
    this.editingUserId.set(String(user.id));
    this.initialUserBranchIds.set([...(user.branchIds ?? [])].sort());
    this.currentSalesmanImageUrl.set(
      this.section === 'salesmen' ? user.imageUrl ?? null : null,
    );
    this.salesmanImagePreview.set(
      this.section === 'salesmen' ? user.imageUrl ?? null : null,
    );
    this.userForm.set({
      name: user.name,
      email: user.email,
      password: '',
      role: user.role,
      phone: user.phone ?? '',
      employeeCode: user.employeeCode ?? '',
      territory: user.territory ?? '',
      commissionRate: user.commissionRate ?? null,
      maxTransactionAmount: user.maxTransactionAmount ?? null,
      branchIds: user.branchIds ?? [],
      branchActions: Object.fromEntries((user.branchIds ?? []).map((branchId) => [branchId, [...allBranchActions]])),
      changeReason: '',
    });
    this.initialBranchPolicy.set(this.serializeBranchPolicy(user.branchIds ?? [], Object.fromEntries(
      (user.branchIds ?? []).map((branchId) => [branchId, [...allBranchActions]])
    )));
    this.api.getUserBranchPermissions(String(user.id)).subscribe({
      next: (policies) => {
        const actions = Object.fromEntries(policies.map((policy) => [
          policy.branchId,
          policy.configured ? policy.actions : [...allBranchActions],
        ]));
        this.userForm.update((form) => ({ ...form, branchActions: actions }));
        this.initialBranchPolicy.set(this.serializeBranchPolicy(user.branchIds ?? [], actions));
      },
      error: (error: unknown) => this.setError(error, 'Izin tindakan per cabang gagal dimuat.'),
    });
    this.errorMessage.set('');
    this.successMessage.set('');
    document.getElementById('user-form')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  protected resetUserForm(): void {
    this.clearSelectedSalesmanImage();
    this.editingUserId.set(null);
    this.initialUserBranchIds.set([]);
    this.currentSalesmanImageUrl.set(null);
    this.salesmanImagePreview.set(null);
    this.userForm.set(emptyUser(this.section === 'salesmen' ? 'salesman' : 'cashier'));
  }

  protected toggleBranchSelection(branchId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.userForm.update((form) => ({
      ...form,
      branchIds: checked
        ? [...new Set([...form.branchIds, branchId])]
        : form.branchIds.filter((id) => id !== branchId),
    }));
  }

  protected branchAssignmentChanged(): boolean {
    return JSON.stringify([...this.userForm().branchIds].sort()) !==
      JSON.stringify(this.initialUserBranchIds());
  }

  protected isBranchActionSelected(branchId: string, action: BranchPermissionAction): boolean {
    return (this.userForm().branchActions[branchId] ?? allBranchActions).includes(action);
  }

  protected toggleBranchAction(branchId: string, action: BranchPermissionAction, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.userForm.update((form) => {
      const current = form.branchActions[branchId] ?? [...allBranchActions];
      return {
        ...form,
        branchActions: {
          ...form.branchActions,
          [branchId]: checked
            ? [...new Set([...current, action])]
            : current.filter((value) => value !== action),
        },
      };
    });
  }

  protected branchPolicyChanged(): boolean {
    return this.serializeBranchPolicy(this.userForm().branchIds, this.userForm().branchActions) !== this.initialBranchPolicy();
  }

  private serializeBranchPolicy(branchIds: string[], policies: Record<string, BranchPermissionAction[]>): string {
    return JSON.stringify([...branchIds].sort().map((branchId) => [branchId, [...(policies[branchId] ?? allBranchActions)].sort()]));
  }

  protected showBranchHistory(user: User): void {
    this.branchHistoryUser.set(user);
    this.branchHistory.set(null);
    this.loadingBranchHistory.set(true);
    this.api.getUserBranchAccessHistory(String(user.id)).subscribe({
      next: (history) => { this.branchHistory.set(history); this.loadingBranchHistory.set(false); },
      error: (error: unknown) => {
        this.loadingBranchHistory.set(false);
        this.setError(error, 'Riwayat penugasan cabang gagal dimuat.');
      },
    });
  }

  protected closeBranchHistory(): void {
    this.branchHistoryUser.set(null);
    this.branchHistory.set(null);
    this.loadingBranchHistory.set(false);
  }

  protected branchNamesFromIds(ids: string[]): string {
    return ids.map((id) => {
      const branch = this.branches().find((candidate) => candidate.id === id);
      return branch ? `${branch.code} · ${branch.name}` : id;
    }).join(', ') || 'Tidak ada';
  }

  protected onSalesmanImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) {
      this.clearSelectedSalesmanImage();
      this.restoreSalesmanImagePreview();
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        file.size > 5 * 1024 * 1024) {
      this.errorMessage.set('Gambar harus JPEG, PNG, atau WebP dan maksimal 5 MiB.');
      input.value = '';
      this.clearSelectedSalesmanImage();
      this.restoreSalesmanImagePreview();
      return;
    }

    this.errorMessage.set('');
    this.revokeSelectedImageObjectUrl();
    const previewUrl = URL.createObjectURL(file);
    this.selectedImageObjectUrl.set(previewUrl);
    this.salesmanImagePreview.set(previewUrl);
    this.selectedSalesmanImage.set(file);
  }

  protected removeSalesmanImage(): void {
    const id = this.editingUserId();
    if (!id) return;
    this.savingUser.set(true);
    this.errorMessage.set('');
    this.api.removeSalesmanImage(id).subscribe({
      next: () => {
        this.currentSalesmanImageUrl.set(null);
        this.salesmanImagePreview.set(null);
        this.loadUsers();
        this.savingUser.set(false);
        this.successMessage.set('Gambar salesman berhasil dihapus.');
      },
      error: (error: unknown) => {
        this.setError(error, 'Gambar salesman gagal dihapus.');
        this.savingUser.set(false);
      },
    });
  }

  protected imageUrl(path: string | null): string | null {
    if (!path) return null;
    return /^(https?:|blob:|data:)/i.test(path) ? path : path.startsWith('/') ? path : `/${path}`;
  }

  protected deactivateUser(user: User): void {
    if (!window.confirm(`Nonaktifkan akun ${user.name}?`)) return;
    const userId = String(user.id);
    this.deactivatingUserId.set(userId);
    this.errorMessage.set('');
    this.successMessage.set('');
    const request =
      this.section === 'salesmen'
        ? this.api.deactivateSalesman(userId)
        : this.api.deactivateUser(userId);
    request.subscribe({
      next: () => {
        this.users.update((users) =>
          users.map((current) =>
            String(current.id) === userId ? { ...current, active: false } : current,
          ),
        );
        if (this.editingUserId() === userId) this.resetUserForm();
        this.deactivatingUserId.set(null);
        this.successMessage.set(`Akun ${user.name} berhasil dinonaktifkan.`);
      },
      error: (error: unknown) => {
        this.setError(error, 'Akun gagal dinonaktifkan.');
        this.deactivatingUserId.set(null);
      },
    });
  }

  protected beginAccessReset(user: User): void {
    this.accessResetUser.set(user);
    this.accessResetPassword.set('');
    this.restoreAccessAccount.set(false);
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  protected cancelAccessReset(): void {
    this.accessResetUser.set(null);
    this.accessResetPassword.set('');
    this.restoreAccessAccount.set(false);
  }

  protected setRestoreAccessAccount(event: Event): void {
    this.restoreAccessAccount.set((event.target as HTMLInputElement).checked);
  }

  protected submitAccessReset(): void {
    const user = this.accessResetUser();
    const password = this.accessResetPassword();
    if (!user || password.length < 12) {
      this.errorMessage.set('Kata sandi baru harus memiliki minimal 12 karakter.');
      return;
    }
    this.resettingAccess.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.resetUserAccess(String(user.id), {
      password,
      restoreAccount: this.restoreAccessAccount(),
    }).subscribe({
      next: (result) => {
        this.users.update((users) => users.map((current) =>
          String(current.id) === result.userId
            ? { ...current, active: result.active }
            : current,
        ));
        this.resettingAccess.set(false);
        this.successMessage.set(
          `Akses ${user.name} diperbarui; ${result.sessionsRevoked} sesi lama dicabut.`,
        );
        this.cancelAccessReset();
      },
      error: (error: unknown) => {
        this.setError(error, 'Akses pengguna gagal direset.');
        this.resettingAccess.set(false);
      },
    });
  }

  protected saveUser(): void {
    const form = this.userForm();
    if (form.branchIds.length === 0) {
      this.errorMessage.set('Pilih setidaknya satu cabang untuk pengguna.');
      return;
    }
    if (this.editingUserId() && (this.branchAssignmentChanged() || this.branchPolicyChanged()) && form.changeReason.trim().length < 5) {
      this.errorMessage.set('Alasan perubahan izin cabang wajib diisi minimal 5 karakter.');
      return;
    }
    this.savingUser.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    const id = this.editingUserId();
    const request = id
      ? this.section === 'salesmen'
        ? this.api.updateSalesman(id, {
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim() || null,
            employeeCode: form.employeeCode.trim() || null,
            territory: form.territory.trim() || null,
            commissionRate: form.commissionRate,
            branchIds: form.branchIds,
            changeReason: form.changeReason,
            maxTransactionAmount: form.maxTransactionAmount,
          })
        : this.api.updateUser(id, {
            name: form.name.trim(),
            email: form.email.trim(),
            role: form.role,
            branchIds: form.branchIds,
            changeReason: form.changeReason,
            maxTransactionAmount: form.maxTransactionAmount,
          })
      : this.section === 'salesmen'
        ? this.api.createSalesman({
            name: form.name.trim(),
            email: form.email.trim(),
            password: form.password,
            phone: form.phone.trim() || null,
            employeeCode: form.employeeCode.trim() || null,
            territory: form.territory.trim() || null,
            commissionRate: form.commissionRate,
            maxTransactionAmount: form.maxTransactionAmount,
            branchIds: form.branchIds,
          })
        : this.api.createUser({
            name: form.name.trim(),
            email: form.email.trim(),
            password: form.password,
            role: form.role,
            branchIds: form.branchIds,
            maxTransactionAmount: form.maxTransactionAmount,
          } satisfies UserCreateRequest);
    request.subscribe({
      next: (user) => {
        if (!id || this.branchPolicyChanged()) {
          const branchPolicyReason = form.changeReason.trim() || 'Pengaturan izin cabang awal';
          this.api.replaceUserBranchPermissions(String(user.id), {
            branches: form.branchIds.map((branchId) => ({
              branchId,
              actions: form.branchActions[branchId] ?? [...allBranchActions],
            })),
            changeReason: branchPolicyReason,
          }).subscribe({
            next: () => this.finishUserSave(user, id),
            error: (error: unknown) => {
              this.setError(error, 'Akun tersimpan, tetapi izin per cabang gagal disimpan. Buka kembali pengguna dan simpan izinnya.');
              this.savingUser.set(false);
              this.loadUsers();
            },
          });
          return;
        }
        this.finishUserSave(user, id);
      },
      error: (error: unknown) =>
        this.fail(error, id ? 'Pengguna gagal diperbarui.' : 'Akun gagal dibuat.'),
    });
  }

  private finishUserSave(user: User, id: string | null): void {
    const selectedImage = this.section === 'salesmen' ? this.selectedSalesmanImage() : null;
    if (!selectedImage) {
      this.userSaved(user, Boolean(id));
      return;
    }
    const salesmanId = String(user.id);
    if (!id) {
      this.editingUserId.set(salesmanId);
      this.userForm.update((form) => ({ ...form, password: '' }));
    }
    this.api.uploadSalesmanImage(salesmanId, selectedImage).subscribe({
      next: (updatedUser) => this.userSaved(updatedUser, Boolean(id)),
      error: (error: unknown) => {
        this.setError(error, 'Silakan coba unggah gambar kembali.');
        this.successMessage.set('Data salesman tersimpan, tetapi gambar gagal diunggah.');
        this.savingUser.set(false);
        this.loadUsers();
      },
    });
  }

  private userSaved(user: User, wasEditing: boolean): void {
    this.loadUsers();
    this.resetUserForm();
    this.savingUser.set(false);
    this.successMessage.set(
      wasEditing
        ? 'Data pengguna berhasil diperbarui.'
        : `Akun ${user.email} berhasil dibuat sebagai ${this.roleLabel(user.role)}.`,
    );
  }

  updateRoleNameDraft(roleId: string, name: string): void {
    this.roleNameDrafts.update((drafts) => ({ ...drafts, [roleId]: name }));
  }

  protected saveRoleName(role: UserRole): void {
    const name = this.roleNameDrafts()[role.id]?.trim() ?? '';
    if (!name) {
      this.errorMessage.set('Nama role wajib diisi.');
      return;
    }

    this.savingRoleId.set(role.id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.updateUserRole(role.id, { name }).subscribe({
      next: (updatedRole) => {
        this.userRoles.update((roles) =>
          roles.map((current) => (current.id === updatedRole.id ? updatedRole : current)),
        );
        this.updateRoleNameDraft(updatedRole.id, updatedRole.name);
        this.savingRoleId.set(null);
        this.successMessage.set(`Nama role ${updatedRole.code} berhasil diperbarui.`);
      },
      error: (error: unknown) => {
        this.setError(error, 'Nama role gagal diperbarui.');
        this.savingRoleId.set(null);
      },
    });
  }

  protected isRolePermissionSelected(roleId: string, permission: RolePermission): boolean {
    return (this.rolePermissionDrafts()[roleId] ?? []).includes(permission);
  }

  protected toggleRolePermission(roleId: string, permission: RolePermission, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.rolePermissionDrafts.update((drafts) => {
      const current = drafts[roleId] ?? [];
      return {
        ...drafts,
        [roleId]: checked
          ? [...new Set([...current, permission])]
          : current.filter((value) => value !== permission),
      };
    });
  }

  protected updateRoleChangeReason(roleId: string, reason: string): void {
    this.roleChangeReasonDrafts.update((drafts) => ({ ...drafts, [roleId]: reason }));
  }

  protected saveRolePermissions(role: UserRole): void {
    if (role.code === 'admin') return;
    const permissions = this.rolePermissionDrafts()[role.id] ?? [];
    const currentPermissions = role.permissions ?? [];
    if ([...permissions].sort().join('|') === [...currentPermissions].sort().join('|')) {
      this.errorMessage.set('Tidak ada perubahan izin untuk disimpan.');
      return;
    }
    const changeReason = this.roleChangeReasonDrafts()[role.id]?.trim() ?? '';
    if (changeReason.length < 5) {
      this.errorMessage.set('Alasan perubahan izin wajib diisi minimal 5 karakter.');
      return;
    }
    this.savingRoleId.set(role.id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.updateUserRole(role.id, { permissions, changeReason }).subscribe({
      next: (updatedRole) => {
        this.userRoles.update((roles) =>
          roles.map((current) => (current.id === updatedRole.id ? updatedRole : current)),
        );
        this.rolePermissionDrafts.update((drafts) => ({
          ...drafts,
          [updatedRole.id]: updatedRole.permissions ?? [],
        }));
        this.updateRoleChangeReason(updatedRole.id, '');
        this.savingRoleId.set(null);
        this.successMessage.set(`Hak akses role ${updatedRole.name} berhasil diperbarui.`);
      },
      error: (error: unknown) => {
        this.setError(error, 'Hak akses role gagal diperbarui.');
        this.savingRoleId.set(null);
      },
    });
  }

  updateRoleField<K extends keyof RoleForm>(field: K, value: RoleForm[K]): void {
    this.roleForm.update((form) => ({ ...form, [field]: value }));
  }

  protected createRole(): void {
    const form = this.roleForm();
    const code = form.code.trim().toLocaleLowerCase('en-US');
    const name = form.name.trim();
    if (!/^[a-z][a-z0-9_-]{1,49}$/.test(code) || !name) {
      this.errorMessage.set('Kode role harus 2–50 karakter dan nama role wajib diisi.');
      return;
    }

    this.savingNewRole.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.createUserRole({ code, name, permissions: [], active: true }).subscribe({
      next: (role) => {
        this.userRoles.update((roles) =>
          [...roles, role].sort((a, b) => a.code.localeCompare(b.code)),
        );
        this.rolePage.set(1);
        this.roleNameDrafts.update((drafts) => ({ ...drafts, [role.id]: role.name }));
        this.roleForm.set({ code: '', name: '' });
        this.savingNewRole.set(false);
        this.successMessage.set(`Role ${role.name} berhasil ditambahkan.`);
      },
      error: (error: unknown) => {
        this.setError(error, 'Role gagal ditambahkan.');
        this.savingNewRole.set(false);
      },
    });
  }

  protected toggleRoleActive(role: UserRole): void {
    const nextActive = !role.active;
    if (
      !window.confirm(
        nextActive
          ? `Aktifkan role ${role.name}?`
          : `Nonaktifkan role ${role.name}? Pengguna dengan role ini tidak dapat login.`,
      )
    )
      return;

    this.deactivatingRoleId.set(role.id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.updateUserRole(role.id, { active: nextActive }).subscribe({
      next: (updatedRole) => {
        this.userRoles.update((roles) =>
          roles.map((current) => (current.id === updatedRole.id ? updatedRole : current)),
        );
        this.deactivatingRoleId.set(null);
        this.successMessage.set(
          `Role ${updatedRole.name} berhasil ${updatedRole.active ? 'diaktifkan' : 'dinonaktifkan'}.`,
        );
      },
      error: (error: unknown) => {
        this.setError(error, 'Status role gagal diperbarui.');
        this.deactivatingRoleId.set(null);
      },
    });
  }

  protected roleLabel(role: string): string {
    const roleCode = role === 'cashier' ? 'kasir' : role;
    return this.userRoles().find((userRole) => userRole.code === roleCode)?.name ?? role;
  }

  protected userId(user: User): string {
    return String(user.id);
  }

  protected branchNames(user: User): string {
    const names = this.branches()
      .filter((branch) => user.branchIds?.includes(branch.id))
      .map((branch) => branch.name);
    return names.join(', ') || 'Tanpa cabang';
  }

  protected formRole(roleCode: UserRole['code']): User['role'] {
    return roleCode === 'kasir' ? 'cashier' : roleCode;
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.setError(error, fallback);
    this.savingUser.set(false);
  }

  private setError(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
  }

  private clearSelectedSalesmanImage(): void {
    this.revokeSelectedImageObjectUrl();
    this.selectedSalesmanImage.set(null);
  }

  private revokeSelectedImageObjectUrl(): void {
    const url = this.selectedImageObjectUrl();
    if (url) URL.revokeObjectURL(url);
    this.selectedImageObjectUrl.set(null);
  }

  private restoreSalesmanImagePreview(): void {
    this.salesmanImagePreview.set(this.currentSalesmanImageUrl());
  }
}
