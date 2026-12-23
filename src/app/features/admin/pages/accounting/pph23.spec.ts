import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { estimatePph23 } from '../../../../shared/utils/pph23';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import { AccountingPage } from './accounting-page';
import { Pph23WithholdingsPage } from './pph23-withholdings-page';

const auth = { user: signal({ name: 'Admin', role: 'admin' }), permissions: signal([]), loadPermissions: () => of([]), logout: () => of(undefined) };
const commonProviders = [
  provideRouter([]),
  { provide: AuthService, useValue: auth },
  { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
];

describe('PPh 23 estimate', () => {
  it('rounds down to whole rupiah and uses the category rate', () => {
    expect(estimatePph23('services', 1_234_567)).toEqual({ rate: 2, amount: 24_691 });
    expect(estimatePph23('royalty', 500_000)).toEqual({ rate: 15, amount: 75_000 });
    expect(estimatePph23('services', 0)).toEqual({ rate: 2, amount: 0 });
  });
});

// Renders the full accounting page, which can exceed the 5 s default on a loaded machine.
describe('paying a supplier invoice with PPh 23', { timeout: 20_000 }, () => {
  it('sends the category, DPP and object code and reports the withheld amount', async () => {
    TestBed.resetTestingModule();
    const settleOpenItem = vi.fn(() => of({
      id: 'oi1', settledAmount: '1110000.00', outstandingAmount: '0.00', status: 'paid' as const,
      withholding: { id: 'w1', category: 'services', objectCode: '24-104-14', baseAmount: '1000000.00', rate: 2, amount: '20000.00', netPaid: '1090000.00', withoutTaxId: false, taxPeriod: '2026-12' },
    }));
    await TestBed.configureTestingModule({
      imports: [AccountingPage],
      providers: [
        ...commonProviders,
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ section: 'payables' })) } },
        { provide: ACCOUNTING_REPOSITORY, useValue: {
          getOpenItems: () => of([{ id: 'oi1', kind: 'payable', vendorId: 'v1', vendorName: 'CV Jasa', reference: 'INV-7', description: 'Jasa servis', issueDate: '2026-12-01', dueDate: null, total: '1110000.00', settledAmount: '0.00', outstandingAmount: '1110000.00', status: 'open' }]),
          getParties: () => of([]), listParties: () => of([]), settleOpenItem,
        } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(AccountingPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance as unknown as {
      selectedOpenItemId: { set: (id: string) => void };
      updatePaymentDraft: (key: string, value: unknown) => void;
      settleOpenItem: () => void;
    };
    page.selectedOpenItemId.set('oi1');
    page.updatePaymentDraft('amount', '1110000');
    page.updatePaymentDraft('paymentMethod', 'bank_transfer');
    page.updatePaymentDraft('withhold', true);
    page.updatePaymentDraft('pph23Base', '1000000');
    page.updatePaymentDraft('pph23ObjectCode', ' 24-104-14 ');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Perkiraan PPh 23 2%');
    page.settleOpenItem();
    fixture.detectChanges();
    expect(settleOpenItem).toHaveBeenCalledWith('oi1', expect.objectContaining({
      amount: '1110000', paymentMethod: 'bank_transfer',
      withholding: { category: 'services', baseAmount: '1000000', objectCode: '24-104-14' },
    }));
    expect(element.textContent).toContain('PPh 23 2% dipotong');
  });
});

describe('Pph23WithholdingsPage', () => {
  async function setup() {
    TestBed.resetTestingModule();
    const register = {
      period: '2026-12',
      summary: { count: 2, baseAmount: '1500000.00', amount: '40000.00', withoutCertificate: 2 },
      data: [
        { id: 'w1', taxType: 'pph23', category: 'services', objectCode: '24-104-14', baseAmount: '1000000.00', rate: '2.00', amount: '20000.00', vendorId: 'v1', vendorName: 'CV Jasa', vendorNpwp: '0123456789012345', vendorNitku: null, vendorTaxName: 'CV JASA MANDIRI', withoutTaxId: false, taxPeriod: '2026-12', withheldAt: '2026-12-15', certificateNumber: null, journalId: 'j1', invoiceReference: 'INV-7' },
        { id: 'w2', taxType: 'pph23', category: 'rent', objectCode: null, baseAmount: '500000.00', rate: '4.00', amount: '20000.00', vendorId: 'v2', vendorName: 'Pak Ali', vendorNpwp: null, vendorNitku: null, vendorTaxName: 'Pak Ali', withoutTaxId: true, taxPeriod: '2026-12', withheldAt: '2026-12-20', certificateNumber: null, journalId: 'j2', invoiceReference: 'INV-9' },
      ],
    };
    const getTaxWithholdings = vi.fn(() => of(register));
    const setWithholdingCertificate = vi.fn(() => of({ id: 'w1', certificateNumber: 'BP-0001' }));
    await TestBed.configureTestingModule({
      imports: [Pph23WithholdingsPage],
      providers: [...commonProviders, { provide: ACCOUNTING_REPOSITORY, useValue: { getTaxWithholdings, setWithholdingCertificate } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(Pph23WithholdingsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement, getTaxWithholdings, setWithholdingCertificate };
  }

  it('lists the period with totals and flags vendors without NPWP', async () => {
    const { element, getTaxWithholdings } = await setup();
    expect(getTaxWithholdings).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}$/));
    expect(element.textContent).toContain('CV JASA MANDIRI');
    expect(element.textContent).toContain('0123 4567 8901 2345');
    expect(element.textContent).toContain('Tanpa NPWP');
    expect(element.textContent).toMatch(/Rp\s?40\.000/);
  });

  it('saves a certificate number and updates the missing count', async () => {
    const { fixture, element, setWithholdingCertificate } = await setup();
    const input = element.querySelector<HTMLInputElement>('#certificate-w1')!;
    input.value = ' BP-0001 '; input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    Array.from(element.querySelectorAll('button')).find((button) => button.textContent?.trim() === 'Simpan')!.click();
    fixture.detectChanges();
    expect(setWithholdingCertificate).toHaveBeenCalledWith('w1', 'BP-0001');
    expect(element.textContent).toContain('Nomor bukti potong BP-0001 disimpan.');
    expect(Array.from(element.querySelectorAll('article')).map((card) => card.textContent)).toContainEqual(expect.stringContaining('Belum ada nomor bukti potong1'));
  });
});
