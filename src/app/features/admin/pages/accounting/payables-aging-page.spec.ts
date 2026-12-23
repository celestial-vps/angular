import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import { VENDOR_REPOSITORY } from '../../application/vendor-repository.token';
import { PayablesAgingPage } from './payables-aging-page';

const zeroBuckets = { current: '0.00', '1-30': '0.00', '31-60': '0.00', '61-90': '0.00', '90+': '0.00' };
const report = {
  asOf: '2026-12-31',
  totalOutstanding: '1500000.00',
  buckets: [
    { bucket: 'current' as const, count: 1, outstandingAmount: '1000000.00' },
    { bucket: '1-30' as const, count: 0, outstandingAmount: '0.00' },
    { bucket: '31-60' as const, count: 1, outstandingAmount: '500000.00' },
    { bucket: '61-90' as const, count: 0, outstandingAmount: '0.00' },
    { bucket: '90+' as const, count: 0, outstandingAmount: '0.00' },
  ],
  dueSoon: { days: 7, count: 1, outstandingAmount: '1000000.00' },
  vendors: [{ vendorId: 'v1', vendorName: 'PT Pemasok', count: 2, totalOutstanding: '1500000.00', buckets: { ...zeroBuckets, current: '1000000.00', '31-60': '500000.00' }, oldestDaysPastDue: 45 }],
  items: [
    { id: 'i1', vendorId: 'v1', vendorName: 'PT Pemasok', reference: 'INV-45', description: 'Tagihan', issueDate: '2026-10-01', dueDate: '2026-11-16', total: '500000.00', paidAmount: '0.00', outstandingAmount: '500000.00', daysPastDue: 45, daysUntilDue: -45, bucket: '31-60' as const },
    { id: 'i2', vendorId: 'v1', vendorName: 'PT Pemasok', reference: 'INV-NEW', description: 'Tagihan', issueDate: '2026-12-20', dueDate: '2027-01-05', total: '1200000.00', paidAmount: '200000.00', outstandingAmount: '1000000.00', daysPastDue: 0, daysUntilDue: 5, bucket: 'current' as const },
  ],
};

describe('PayablesAgingPage', { timeout: 20_000 }, () => {
  async function setup() {
    TestBed.resetTestingModule();
    const accounting = { getPayablesAging: vi.fn(() => of(report)) };
    await TestBed.configureTestingModule({
      imports: [PayablesAgingPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal({ name: 'Admin', role: 'admin' }), permissions: signal([]), loadPermissions: () => of([]), logout: () => of(undefined) } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
        { provide: ACCOUNTING_REPOSITORY, useValue: accounting },
        { provide: VENDOR_REPOSITORY, useValue: { getVendors: vi.fn(() => of({ data: [{ id: 'v1', name: 'PT Pemasok', active: true }], pagination: { page: 1, limit: 100, total: 1 } })) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(PayablesAgingPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, accounting, element: fixture.nativeElement as HTMLElement };
  }

  it('loads the report for today and shows totals, buckets, vendors and items', async () => {
    const { accounting, element } = await setup();
    expect(accounting.getPayablesAging).toHaveBeenCalledWith({ asOf: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), vendorId: undefined });
    const text = element.textContent ?? '';
    expect(text).toContain('Sudah lewat jatuh tempo');
    expect(text).toContain('31–60 hari');
    expect(text).toContain('PT Pemasok');
    expect(text).toContain('45 hari lewat');
    expect(text).toContain('INV-NEW');
    expect(element.querySelectorAll('tbody tr').length).toBe(5 + 1 + 2);
  });

  it('drills down to one vendor', async () => {
    const { fixture, accounting, element } = await setup();
    (element.querySelector('.aging-link') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(accounting.getPayablesAging).toHaveBeenLastCalledWith({ asOf: expect.any(String), vendorId: 'v1' });
  });
});
