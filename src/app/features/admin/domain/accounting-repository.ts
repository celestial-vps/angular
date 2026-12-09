import { Observable } from 'rxjs';
import {
  AccountingAccount,
  AccountingAsset,
  AccountingDashboard,
  AccountingJournal,
  AccountingJournalRequest,
  AccountingOpenItem,
  AccountingOpenItemKind,
  AccountingReceivableAging,
  AccountingReceivableFollowUp,
  AccountingParty,
  AccountingPeriod,
  AccountingCashFlowForecast,
  AccountingFinancialScenario,
  AccountingReport,
  AccountingReportType,
  AccountingSettings
} from './models/accounting.models';

export interface AccountingRepository {
  getDashboard(from: string, to: string): Observable<AccountingDashboard>;
  getAccounts(): Observable<AccountingAccount[]>;
  createAccount(input: Omit<AccountingAccount, 'id' | 'active' | 'system'>): Observable<AccountingAccount>;
  updateAccount(id: string, input: { name?: string; active?: boolean }): Observable<AccountingAccount>;
  getJournals(from: string, to: string): Observable<AccountingJournal[]>;
  createJournal(input: AccountingJournalRequest): Observable<AccountingJournal>;
  createOpeningBalance(input: AccountingJournalRequest): Observable<AccountingJournal>;
  createCashTransaction(input: {
    entryDate: string; description: string; direction: 'receipt' | 'payment';
    counterpartAccountId: string; amount: string; paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
  }): Observable<AccountingJournal>;
  createExpense(input: {
    entryDate: string; description: string; accountId?: string;
    amount: string; paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
  }): Observable<AccountingJournal>;
  getParties(kind: 'customer' | 'vendor'): Observable<AccountingParty[]>;
  getOpenItems(kind: AccountingOpenItemKind): Observable<AccountingOpenItem[]>;
  getReceivablesAging(asOf?: string): Observable<AccountingReceivableAging>;
  recordReceivableFollowUp(id: string, input: {
    contactMethod: AccountingReceivableFollowUp['contactMethod'];
    note: string;
    nextFollowUpAt: string | null;
  }): Observable<AccountingReceivableFollowUp>;
  createReceivable(input: {
    customerId: string; reference: string; description: string; issueDate: string;
    dueDate: string | null; total: string; taxAmount: string;
  }): Observable<AccountingOpenItem>;
  settleOpenItem(id: string, input: {
    paidAt: string; amount: string; paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
  }): Observable<{ id: string; settledAmount: string; outstandingAmount: string; status: 'open' | 'partial' | 'paid' }>;
  getAssets(): Observable<AccountingAsset[]>;
  capitalizeAsset(id: string, input: {
    entryDate: string; paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
  }): Observable<AccountingJournal>;
  configureAsset(id: string, input: {
    residualValue: string; usefulLifeMonths: number; startDate: string;
  }): Observable<unknown>;
  postAssetDepreciation(id: string, input: { periodDate: string }): Observable<unknown>;
  getSettings(): Observable<AccountingSettings>;
  updateSettings(input: AccountingSettings): Observable<AccountingSettings>;
  getPeriods(): Observable<AccountingPeriod[]>;
  closePeriod(input: { startDate: string; endDate: string }): Observable<AccountingPeriod>;
  reopenPeriod(id: string, reason: string): Observable<AccountingPeriod>;
  getCashFlowForecast(input: { asOf: string; horizonDays: number }): Observable<AccountingCashFlowForecast>;
  simulateFinancialScenario(input: {
    asOf: string; horizonDays: number; salesChangePercent: number;
    priceChangePercent: number; expenseChangePercent: number;
  }): Observable<AccountingFinancialScenario>;
  getReport(type: AccountingReportType, from: string, to: string): Observable<AccountingReport>;
}
