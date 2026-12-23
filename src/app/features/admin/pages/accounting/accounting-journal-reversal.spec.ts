import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import { AccountingPage } from './accounting-page';

const line = (id: string, debit: string, credit: string) =>
  ({ id, accountId: id, accountCode: id, accountName: id, description: null, debit, credit });
const journal = (overrides: Record<string, unknown>) => ({
  id: 'j1', entryDate: '2026-12-05', description: 'Biaya sewa', sourceType: null, sourceId: null, createdAt: '',
  lines: [line('l1', '100.00', '0.00'), line('l2', '0.00', '100.00')], reversible: true, reversedByJournalId: null, reversedOn: null,
  ...overrides,
});

// The accounting page is large; its first render can exceed the 5 s default on a loaded machine.
describe('AccountingPage journal reversal', { timeout: 20_000 }, () => {
  async function setup(journals: unknown[]) {
    TestBed.resetTestingModule();
    const reverseJournal = vi.fn(() => of({ id: 'rev-1' }));
    const getJournals = vi.fn(() => of(journals));
    await TestBed.configureTestingModule({
      imports: [AccountingPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ section: 'journals' })), snapshot: { data: {}, queryParamMap: convertToParamMap({}) } } },
        { provide: AuthService, useValue: { user: signal({ name: 'Admin', role: 'admin' }), permissions: signal([]), loadPermissions: () => of([]), logout: () => of(undefined) } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
        { provide: ACCOUNTING_REPOSITORY, useValue: {
          getAccounts: () => of([]), getJournals, getUnpostedJournalDrafts: () => of([]),
          getSettings: () => of({ functionalCurrency: 'IDR' }), reverseJournal,
        } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(AccountingPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const buttonWithText = (text: string) =>
      Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.trim() === text);
    return { fixture, element, reverseJournal, getJournals, buttonWithText };
  }

  it('offers reversal only for manual journals that are not reversed yet', async () => {
    const { element } = await setup([
      journal({ id: 'j1' }),
      journal({ id: 'j2', reversedByJournalId: 'rev-9', reversedOn: '2026-12-10' }),
      journal({ id: 'j3', sourceType: 'pos_sale', reversible: false }),
    ]);
    expect(Array.from(element.querySelectorAll('button')).filter((button) => button.textContent?.trim() === 'Balik jurnal')).toHaveLength(1);
    expect(element.textContent).toContain('Sudah dibalik');
    expect(element.textContent).toContain('rev-9');
  });

  it('posts the reversal with the date and trimmed reason, then reloads the journals', async () => {
    const { fixture, element, reverseJournal, getJournals, buttonWithText } = await setup([journal({})]);
    buttonWithText('Balik jurnal')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const date = element.querySelector<HTMLInputElement>('#reverseDate-j1')!;
    const reason = element.querySelector<HTMLInputElement>('#reverseReason-j1')!;
    date.value = '2026-12-31'; date.dispatchEvent(new Event('input'));
    reason.value = '  Salah akun beban  '; reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element.querySelector('#reverseReason-j1')!.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(reverseJournal).toHaveBeenCalledWith('j1', { entryDate: '2026-12-31', reason: 'Salah akun beban' });
    expect(getJournals).toHaveBeenCalledTimes(2);
    expect(element.textContent).toContain('Jurnal pembalik untuk "Biaya sewa" diposting.');
  });

  it('blocks a reversal dated before the original journal', async () => {
    const { fixture, element, reverseJournal, buttonWithText } = await setup([journal({})]);
    buttonWithText('Balik jurnal')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const date = element.querySelector<HTMLInputElement>('#reverseDate-j1')!;
    const reason = element.querySelector<HTMLInputElement>('#reverseReason-j1')!;
    date.value = '2026-12-01'; date.dispatchEvent(new Event('input'));
    reason.value = 'Salah akun'; reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element.querySelector('#reverseReason-j1')!.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(reverseJournal).not.toHaveBeenCalled();
    expect(element.textContent).toContain('tidak boleh sebelum tanggal jurnal asal');
  });
});
