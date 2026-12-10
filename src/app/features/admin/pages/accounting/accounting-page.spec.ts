import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import { AccountingPage } from './accounting-page';

describe('AccountingPage', () => {
  it('loads the accounting dashboard and displays posted financial balances', async () => {
    const getDashboard = vi.fn(() => of({
      from: '2026-01-01',
      to: '2026-01-31',
      revenue: '100000.00',
      expenses: '60000.00',
      netProfit: '40000.00',
      cash: '100000.00',
      bank: '0.00',
      receivables: '0.00',
      payables: '0.00',
    }));
    await TestBed.configureTestingModule({
      imports: [AccountingPage],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { user: signal({ name: 'Admin', role: 'admin' }), logout: () => of(undefined) },
        },
        {
          provide: ACCOUNTING_REPOSITORY,
          useValue: {
            getDashboard,
            getAccounts: () => of([]),
            createAccount: () => of({}),
            getJournals: () => of([]),
            createJournal: () => of({}),
            getUnpostedJournalDrafts: () => of([]),
            createJournalDraft: () => of({}),
            postJournalDraft: () => of({}),
            getSettings: () => of({}),
            updateSettings: () => of({}),
            getPeriods: () => of([]),
            closePeriod: () => of({}),
            reopenPeriod: () => of({}),
            getCashFlowForecast: () => of({}),
            simulateFinancialScenario: () => of({}),
            getReport: () => of({}),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AccountingPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getDashboard).toHaveBeenCalledOnce();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Laba bersih');
  });
});
