import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { withInterceptors } from '@angular/common/http';
import { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ManagementPage } from './management-page';
import { authInterceptor } from '../../../../core/http/auth.interceptor';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';

describe('ManagementPage', () => {
  let http: HttpTestingController;
  let routeData: Record<string, unknown>;
  const sampleSalesman = {
    id: '550e8400-e29b-41d4-a716-446655440018',
    name: 'Sari Sales',
    email: 'sari.sales@example.test',
    role: 'salesman' as const,
    active: true,
  };

  beforeEach(async () => {
    routeData = { section: 'users' };
    await TestBed.configureTestingModule({
      imports: [ManagementPage],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: POS_REPOSITORY, useExisting: PosApiService },
        {
          provide: ActivatedRoute,
          useValue: {
            get snapshot() {
              return { data: routeData };
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  function render(
    section: 'users' | 'salesmen' | 'roles' = 'users',
    users = section === 'salesmen' ? [sampleSalesman] : [],
  ): { fixture: ComponentFixture<ManagementPage>; element: HTMLElement } {
    routeData = { section };
    const fixture = TestBed.createComponent(ManagementPage);
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: '/api/v1/navigation/me' }).flush([]);
    http.expectOne({ method: 'GET', url: '/api/v1/user-roles' }).flush([
      {
        id: '550e8400-e29b-41d4-a716-446655440001',
        code: 'admin',
        name: 'Administrator',
        permissions: [],
        active: true,
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440002',
        code: 'kasir',
        name: 'Kasir',
        permissions: [],
        active: true,
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440003',
        code: 'salesman',
        name: 'Salesman',
        permissions: [],
        active: true,
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440004',
        code: 'customer',
        name: 'Customer',
        permissions: [],
        active: true,
      },
    ]);
    if (section === 'users' || section === 'salesmen') {
      const request = http.expectOne(
        (pending) =>
          pending.url === (section === 'salesmen' ? '/api/v1/salesmen/q' : '/api/v1/users'),
      );
      if (section === 'salesmen') {
        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual({
          page: 1,
          limit: 5,
          search: '',
          sortBy: 'name',
          sortOrder: 'asc',
        });
        request.flush({
          data: users,
          pagination: { page: 1, limit: 5, total: users.length },
        });
      } else {
        expect(request.request.method).toBe('GET');
        request.flush({
          data: users,
          pagination: { page: 1, limit: 5, total: users.length, pages: Math.ceil(users.length / 5) },
        });
      }
      http.expectOne('/api/v1/branches').flush([
        {
          id: '550e8400-e29b-41d4-a716-446655440030',
          code: 'MAIN',
          name: 'Cabang Utama',
          address: null,
          phone: null,
          timezone: 'Asia/Jakarta',
          active: true,
          warehouses: [],
        },
      ]);
    }
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows user creation on its own page and loads active role choices', () => {
    const { element } = render('users');
    const roleOptions = Array.from(
      element.querySelectorAll<HTMLOptionElement>('#userRole option'),
    ).map((option) => ({ value: option.value, label: option.textContent?.trim() }));

    expect(roleOptions).toEqual([
      { value: 'admin', label: 'Administrator' },
      { value: 'cashier', label: 'Kasir' },
      { value: 'salesman', label: 'Salesman' },
      { value: 'customer', label: 'Customer' },
    ]);
    expect(element.querySelector('[name="userName"]')).not.toBeNull();
    expect(element.querySelector('[name^="roleName-"]')).toBeNull();
  });

  it('shows built-in role management on its own page', () => {
    const { element } = render('roles');

    expect(element.querySelector('#role-name-550e8400-e29b-41d4-a716-446655440002')).not.toBeNull();
    expect(element.querySelector('[name="userName"]')).toBeNull();
  });

  it('sorts roles by code when the code column is selected', () => {
    const { fixture, element } = render('roles');
    const codeSortButton = element.querySelector<HTMLButtonElement>(
      'thead th:nth-child(2) app-sort-header button',
    );

    expect(codeSortButton).not.toBeNull();
    codeSortButton!.click();
    fixture.detectChanges();

    const visibleCodes = Array.from(element.querySelectorAll('tbody tr td:nth-child(2)'))
      .map((cell) => cell.textContent?.trim());
    expect(visibleCodes).toEqual(['salesman', 'kasir', 'customer', 'admin']);
  });

  it('shows a dedicated salesman list filtered by the salesman role', () => {
    const { element } = render('salesmen');

    expect(element.querySelector('#user-heading')?.textContent).toContain('Salesman');
    expect(element.textContent).toContain('Sari Sales');
    expect(element.textContent).toContain('sari.sales@example.test');
    expect(element.querySelector<HTMLInputElement>('#userRole')?.value).toBe('Salesman');
    expect(element.querySelector('#userRole')?.hasAttribute('readonly')).toBe(true);
    expect(element.querySelector<HTMLInputElement>('#salesmanImage')?.type).toBe('file');
  });

  it('creates a salesman through the dedicated API route without a client role field', () => {
    const { fixture, element } = render('salesmen', []);
    fixture.componentInstance.updateUserField('name', 'Budi Sales');
    fixture.componentInstance.updateUserField('email', 'budi.sales@example.test');
    fixture.componentInstance.updateUserField('password', 'a-secure-password');
    fixture.detectChanges();

    element
      .querySelector<HTMLFormElement>('#user-form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const request = http.expectOne({ method: 'POST', url: '/api/v1/salesmen' });
    expect(request.request.body).toEqual({
      name: 'Budi Sales',
      email: 'budi.sales@example.test',
      password: 'a-secure-password',
      phone: null,
      employeeCode: null,
      territory: null,
      commissionRate: null,
      maxTransactionAmount: null,
      branchIds: ['550e8400-e29b-41d4-a716-446655440030'],
    });
    request.flush({
      message: 'Success',
      data: {
        id: '550e8400-e29b-41d4-a716-446655440032',
        name: 'Budi Sales',
        email: 'budi.sales@example.test',
        role: 'salesman',
        active: true,
      },
    });
    // New accounts get their initial per-branch permissions saved right after creation.
    const branchPermissions = http.expectOne({
      method: 'PUT',
      url: '/api/v1/users/550e8400-e29b-41d4-a716-446655440032/branch-permissions',
    });
    expect(branchPermissions.request.body).toEqual(expect.objectContaining({
      branches: [expect.objectContaining({ branchId: '550e8400-e29b-41d4-a716-446655440030' })],
      changeReason: 'Pengaturan izin cabang awal',
    }));
    branchPermissions.flush({ message: 'Success', data: [] });
    http.expectOne({ method: 'POST', url: '/api/v1/salesmen/q' }).flush({
      data: [],
      pagination: { page: 1, limit: 5, total: 0 },
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('berhasil dibuat sebagai Salesman');
    expect(element.querySelector<HTMLInputElement>('#userName')?.value).toBe('');
    expect(element.querySelector<HTMLInputElement>('#userEmail')?.value).toBe('');
  });

  it('updates a built-in role display name through the role API', () => {
    const { fixture, element } = render('roles');
    const roleId = '550e8400-e29b-41d4-a716-446655440002';
    const roleNameInput = element.querySelector<HTMLInputElement>(`#role-name-${roleId}`);
    expect(roleNameInput).not.toBeNull();
    fixture.componentInstance.updateRoleNameDraft(roleId, 'Kasir Toko');
    fixture.detectChanges();

    roleNameInput!
      .closest('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const request = http.expectOne({ method: 'PATCH', url: `/api/v1/user-roles/${roleId}` });
    expect(request.request.body).toEqual({ name: 'Kasir Toko' });
    request.flush({
      message: 'Success',
      data: { id: roleId, code: 'kasir', name: 'Kasir Toko', permissions: [], active: true },
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('Nama role kasir berhasil diperbarui.');
  });

  it('creates a custom role from the role management page', () => {
    const { fixture, element } = render('roles');
    fixture.componentInstance.updateRoleField('code', 'gudang');
    fixture.componentInstance.updateRoleField('name', 'Petugas Gudang');
    fixture.detectChanges();

    element
      .querySelector<HTMLFormElement>('.role-create-form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const request = http.expectOne({ method: 'POST', url: '/api/v1/user-roles' });
    expect(request.request.body).toEqual({
      code: 'gudang',
      name: 'Petugas Gudang',
      permissions: [],
      active: true,
    });
    request.flush({
      id: '550e8400-e29b-41d4-a716-446655440019',
      code: 'gudang',
      name: 'Petugas Gudang',
      permissions: [],
      active: true,
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('Petugas Gudang');
    expect(element.textContent).toContain('Role Petugas Gudang berhasil ditambahkan.');
    expect(element.querySelector<HTMLInputElement>('#roleCode')?.value).toBe('');
    expect(element.querySelector<HTMLInputElement>('#roleName')?.value).toBe('');
  });

  it('saves task permissions for a role and keeps administrator access implicit', () => {
    const { fixture, element } = render('roles');
    const roleRow = element.querySelector<HTMLElement>(
      '#role-name-550e8400-e29b-41d4-a716-446655440002',
    )?.closest('tr');
    const reportPermission = roleRow?.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(reportPermission).not.toBeNull();
    reportPermission!.click();
    fixture.detectChanges();
    // Permission changes require an audit reason of at least five characters.
    const reason = roleRow?.querySelector<HTMLTextAreaElement>('#role-reason-550e8400-e29b-41d4-a716-446655440002');
    expect(reason).not.toBeNull();
    reason!.value = 'Akses approval stok untuk kasir';
    reason!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    roleRow?.querySelector<HTMLButtonElement>('.role-permission-list button')?.click();
    fixture.detectChanges();
    const request = http.expectOne({
      method: 'PATCH',
      url: '/api/v1/user-roles/550e8400-e29b-41d4-a716-446655440002',
    });
    expect(request.request.body).toEqual({
      permissions: ['inventory.approvals.view'],
      changeReason: 'Akses approval stok untuk kasir',
    });
    request.flush({
      message: 'Success',
      data: {
        id: '550e8400-e29b-41d4-a716-446655440002',
        code: 'kasir',
        name: 'Kasir',
        permissions: ['inventory.approvals.view'],
        active: true,
      },
    });
    fixture.detectChanges();

    const adminRow = element.querySelector<HTMLElement>(
      '#role-name-550e8400-e29b-41d4-a716-446655440001',
    )?.closest('tr');
    expect(adminRow?.querySelector('.role-full-access')?.textContent).toContain('Akses penuh');
    expect(adminRow?.querySelector('input[type="checkbox"]')).toBeNull();
    expect(element.textContent).toContain('Hak akses role Kasir berhasil diperbarui.');
  });

  it('creates a new user without retaining the password in the submitted user list', async () => {
    const { fixture, element } = render('users');
    fixture.componentInstance.updateUserField('name', 'Sari Kasir');
    fixture.componentInstance.updateUserField('email', 'sari@example.test');
    fixture.componentInstance.updateUserField('password', 'password-minimum-12');
    fixture.detectChanges();

    const form = element.querySelector('[name="userName"]')?.closest('form');
    expect(form).not.toBeNull();
    form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const request = http.expectOne({ method: 'POST', url: '/api/v1/users' });
    expect(request.request.body).toEqual({
      name: 'Sari Kasir',
      email: 'sari@example.test',
      password: 'password-minimum-12',
      role: 'kasir',
      maxTransactionAmount: null,
      branchIds: ['550e8400-e29b-41d4-a716-446655440030'],
    });
    request.flush({
      message: 'Success',
      data: {
        id: '550e8400-e29b-41d4-a716-446655440015',
        name: 'Sari Kasir',
        email: 'sari@example.test',
        role: 'kasir',
        active: true,
      },
    });
    const branchPermissions = http.expectOne({
      method: 'PUT',
      url: '/api/v1/users/550e8400-e29b-41d4-a716-446655440015/branch-permissions',
    });
    expect(branchPermissions.request.body).toEqual(expect.objectContaining({
      branches: [expect.objectContaining({ branchId: '550e8400-e29b-41d4-a716-446655440030' })],
    }));
    branchPermissions.flush({ message: 'Success', data: [] });
    http.expectOne(
      '/api/v1/users?page=1&limit=5&search=&sortBy=name&sortOrder=asc',
    ).flush({
      data: [],
      pagination: { page: 1, limit: 5, total: 0, pages: 0 },
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('sari@example.test');
    expect(element.textContent).not.toContain('password-minimum-12');
  });
});
