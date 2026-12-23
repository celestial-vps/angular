import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import { VENDOR_REPOSITORY } from '../../application/vendor-repository.token';
import { VatReturnPage } from './vat-return-page';

const amounts = (count: number, dpp: string, vat: string) => ({ count, dpp, vat });
const summary = {
  period: '2026-12',
  output: {
    posSales: amounts(120, '50000000.00', '5500000.00'), receivableInvoices: amounts(3, '10000000.00', '1100000.00'),
    salesReturns: amounts(2, '1000000.00', '110000.00'), totalDpp: '59000000.00', totalVat: '6490000.00',
  },
  input: { ...amounts(1, '40000000.00', '4400000.00'), maxCreditDelayPeriods: 3 },
  netVat: '2090000.00', result: 'underpaid' as const,
};
const invoice = {
  id: 'in-1', vendorId: 'v1', vendorName: 'PT PEMASOK', vendorNpwp: '0123456789012345', taxInvoiceNumber: '04002600000012345',
  taxInvoiceDate: '2026-12-03', dpp: '40000000.00', vatAmount: '4400000.00', creditPeriod: '2026-12', reference: null, status: 'active' as const, voidReason: null,
};

describe('VatReturnPage', { timeout: 20_000 }, () => {
  async function setup() {
    TestBed.resetTestingModule();
    const accounting = {
      getVatReturn: vi.fn(() => of(summary)),
      getVatInputInvoices: vi.fn(() => of([invoice])),
      createVatInputInvoice: vi.fn(() => of({ ...invoice, id: 'in-2', taxInvoiceNumber: '0400260000001234', creditPeriod: '2026-12' })),
      voidVatInputInvoice: vi.fn(() => of({ ...invoice, status: 'void' as const, voidReason: 'Faktur diganti' })),
    };
    const getVendors = vi.fn(() => of({ data: [
      { id: 'v1', name: 'PT Pemasok', isPkp: true, npwp: '0123456789012345', active: true },
      { id: 'v2', name: 'Toko Biasa', isPkp: false, npwp: null, active: true },
    ], pagination: { page: 1, limit: 100, total: 2 } }));
    await TestBed.configureTestingModule({
      imports: [VatReturnPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal({ name: 'Admin', role: 'admin' }), permissions: signal([]), loadPermissions: () => of([]), logout: () => of(undefined) } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
        { provide: ACCOUNTING_REPOSITORY, useValue: accounting },
        { provide: VENDOR_REPOSITORY, useValue: { getVendors } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(VatReturnPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement, accounting };
  }

  it('shows the output and input VAT and the underpaid result', async () => {
    const { element } = await setup();
    expect(element.textContent).toMatch(/Kurang bayar Rp\s?2\.090\.000/);
    expect(element.textContent).toMatch(/Rp\s?6\.490\.000/);
    expect(element.textContent).toContain('04002600000012345');
  });

  it('offers only PKP vendors and posts a normalised tax invoice number', async () => {
    const { fixture, element, accounting } = await setup();
    const options = Array.from(element.querySelectorAll<HTMLOptionElement>('#vatVendor option')).map((option) => option.value);
    expect(options).toEqual(['', 'v1']);
    const page = fixture.componentInstance as unknown as { update: (key: string, value: string) => void; addInvoice: () => void };
    page.update('vendorId', 'v1');
    page.update('taxInvoiceNumber', '040.002-60.00001234');
    page.update('taxInvoiceDate', '2026-12-05');
    page.update('dpp', '1000000');
    page.update('vatAmount', '110000');
    page.addInvoice();
    fixture.detectChanges();
    expect(accounting.createVatInputInvoice).toHaveBeenCalledWith(expect.objectContaining({
      vendorId: 'v1', taxInvoiceNumber: '0400026000001234', dpp: '1000000', vatAmount: '110000', creditPeriod: null,
    }));
  });

  it('requires a reason before voiding an input invoice', async () => {
    const { fixture, element, accounting } = await setup();
    const page = fixture.componentInstance as unknown as { startVoid: (value: unknown) => void; confirmVoid: (value: unknown) => void; voidReason: { set: (v: string) => void } };
    page.startVoid(invoice);
    page.confirmVoid(invoice);
    fixture.detectChanges();
    expect(accounting.voidVatInputInvoice).not.toHaveBeenCalled();
    expect(element.textContent).toContain('alasan pembatalan minimal 5 karakter');
    page.voidReason.set('Faktur diganti');
    page.confirmVoid(invoice);
    expect(accounting.voidVatInputInvoice).toHaveBeenCalledWith('in-1', 'Faktur diganti');
  });
});
