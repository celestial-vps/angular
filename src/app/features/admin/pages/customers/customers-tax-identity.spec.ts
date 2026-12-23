import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { SavedViewsApiService } from '../../../../core/data-access/saved-views-api.service';
import { CUSTOMER_REPOSITORY } from '../../application/customer-repository.token';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { CustomersPage } from './customers-page';

const NPWP16 = '0123456789012345';
const base = {
  id: 'c1', name: 'PT Maju', phone: '+628123456789', email: null, address: null, notes: null,
  salesmanId: 's1', salesmanName: 'Sari', active: true,
};

describe('CustomersPage tax identity', () => {
  async function setup(customer: Record<string, unknown>) {
    TestBed.resetTestingModule();
    const updateCustomer = vi.fn(() => of({ ...base }));
    await TestBed.configureTestingModule({
      imports: [CustomersPage],
      providers: [
        provideRouter([]),
        { provide: SavedViewsApiService, useValue: { list: () => of([]), save: vi.fn(), remove: vi.fn() } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
        { provide: AuthService, useValue: { user: signal(null), logout: () => of(undefined), loadPermissions: () => of([]), permissions: signal<string[]>([]) } },
        { provide: CUSTOMER_REPOSITORY, useValue: {
          getCustomers: () => of({ data: [customer], pagination: { page: 1, limit: 5, total: 1 } }), updateCustomer,
        } },
        { provide: POS_REPOSITORY, useValue: { getSalesmen: () => of({ data: [], pagination: { page: 1, limit: 5, total: 0 } }) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CustomersPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as unknown as { edit: (value: unknown) => void; save: () => void };
    page.edit(customer);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement, page, updateCustomer };
  }

  it('shows the stored identity and sends normalised digits on save', async () => {
    const { fixture, element, page, updateCustomer } = await setup({
      ...base, taxIdentity: { npwp: NPWP16, nik: null, nitku: null, taxName: 'PT Maju', taxAddress: null, isPkp: true },
    });
    expect(element.querySelector<HTMLInputElement>('#customerNpwp')?.value).toBe(NPWP16);
    const nitku = element.querySelector<HTMLInputElement>('#customerNitku')!;
    nitku.value = `${NPWP16}-000001`; nitku.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    page.save();
    expect(updateCustomer).toHaveBeenCalledWith('c1', expect.objectContaining({
      npwp: NPWP16, nitku: `${NPWP16}000001`, nik: '', taxName: 'PT Maju', isPkp: true,
    }));
  });

  it('blocks saving an inconsistent NITKU', async () => {
    const { fixture, element, page, updateCustomer } = await setup({
      ...base, taxIdentity: { npwp: NPWP16, nik: null, nitku: null, taxName: null, taxAddress: null, isPkp: false },
    });
    const nitku = element.querySelector<HTMLInputElement>('#customerNitku')!;
    nitku.value = '3171012345678901000000'; nitku.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    page.save();
    fixture.detectChanges();
    expect(updateCustomer).not.toHaveBeenCalled();
    expect(element.textContent).toContain('NITKU harus diawali');
  });

  it('neither shows nor sends tax fields when the record was loaded without them', async () => {
    const { element, page, updateCustomer } = await setup({ ...base });
    expect(element.querySelector('#customerNpwp')).toBeNull();
    page.save();
    const [, request] = updateCustomer.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect('npwp' in request).toBe(false);
    expect('nik' in request).toBe(false);
  });
});
