import { Observable } from 'rxjs';
import {
  AccountingAccount,
  AccountingAsset,
  AccountingBankReconciliation,
  AccountingBankReconciliationReviewLine,
  AccountingBankReconciliationPreview,
  AccountingBankStatementLine,
  AccountingDashboard,
  AccountingJournal,
  AccountingJournalDraft,
  AccountingJournalRequest,
  AccountingOpenItem,
  AccountingOpenItemKind,
  AccountingPayablesAging,
  AccountingReceivableAging,
  AccountingReceivableFollowUp,
  AccountingParty,
  AccountingPeriod,
  AccountingCloseChecklist,
  AccountingCashFlowForecast,
  AccountingFinancialScenario,
  AccountingFxRatesResponse,
  AccountingFxRevaluationResult,
  AccountingRecurringJournal,
  AccountingReport,
  AccountingReportType,
  AccountingSettings,
  AccountingSettlementResult,
  AccountingWithholdingRegister,
  AccountingWithholdingRequest,
  VatInputInvoice,
  VatInputInvoiceRequest,
  VatReturnSummary
} from './models/accounting.models';

export interface AccountingRepository {
  getDashboard(from: string, to: string): Observable<AccountingDashboard>;
  listBankReconciliations(): Observable<AccountingBankReconciliation[]>;
  listBankReconciliationLines(reconciliationId: string): Observable<AccountingBankReconciliationReviewLine[]>;
  matchBankReconciliationLine(reconciliationId: string, lineId: string, journalLineId: string): Observable<{
    reconciliationId: string;
    lineId: string;
    journalLineId: string;
    matchStatus: 'matched';
  }>;
  previewBankReconciliation(input: {
    accountId: string;
    statementReference: string;
    statementDate: string;
    lines: AccountingBankStatementLine[];
  }): Observable<AccountingBankReconciliationPreview>;
  saveBankReconciliation(input: {
    accountId: string;
    statementReference: string;
    statementDate: string;
    lines: AccountingBankStatementLine[];
  }): Observable<AccountingBankReconciliationPreview & { id: string; status: 'saved' }>;
  getAccounts(): Observable<AccountingAccount[]>;
  createAccount(input: Omit<AccountingAccount, 'id' | 'active' | 'system'>): Observable<AccountingAccount>;
  updateAccount(id: string, input: { name?: string; active?: boolean }): Observable<AccountingAccount>;
  getJournals(from: string, to: string): Observable<AccountingJournal[]>;
  createJournal(input: AccountingJournalRequest): Observable<AccountingJournal>;
  reverseJournal(id: string, input: { entryDate: string; reason: string }): Observable<AccountingJournal>;
  getUnpostedJournalDrafts(): Observable<AccountingJournalDraft[]>;
  createJournalDraft(input: AccountingJournalRequest): Observable<AccountingJournalDraft>;
  postJournalDraft(id: string): Observable<AccountingJournal>;
  getRecurringJournals(): Observable<AccountingRecurringJournal[]>;
  createRecurringJournal(input: {
    name: string;
    description: string;
    startDate: string;
    endDate: string | null;
    dayOfMonth: number;
    lines: AccountingJournalRequest['lines'];
  }): Observable<AccountingRecurringJournal>;
  setRecurringJournalActive(id: string, active: boolean): Observable<AccountingRecurringJournal>;
  processDueRecurringJournals(asOf?: string): Observable<{
    asOf: string;
    posted: Array<{ templateId: string; periodDate: string; journalId: string }>;
    skipped: Array<{ templateId: string; periodDate: string; reason: string }>;
    failures: Array<{ templateId: string; periodDate: string; error: string }>;
  }>;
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
  getPayablesAging(filter?: { asOf?: string; vendorId?: string }): Observable<AccountingPayablesAging>;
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
    withholding?: AccountingWithholdingRequest | null;
  }): Observable<AccountingSettlementResult>;
  getTaxWithholdings(period: string): Observable<AccountingWithholdingRegister>;
  getVatReturn(period: string): Observable<VatReturnSummary>;
  getVatInputInvoices(period: string, includeVoid?: boolean): Observable<VatInputInvoice[]>;
  createVatInputInvoice(input: VatInputInvoiceRequest): Observable<VatInputInvoice>;
  voidVatInputInvoice(id: string, reason: string): Observable<VatInputInvoice>;
  setWithholdingCertificate(id: string, certificateNumber: string): Observable<{ id: string; certificateNumber: string | null }>;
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
  getFxRates(currencyCode?: string): Observable<AccountingFxRatesResponse>;
  saveFxRate(input: {
    currencyCode: string; effectiveDate: string; functionalUnitsPerUnit: number; source: string;
  }): Observable<AccountingFxRatesResponse['data'][number]>;
  revalueFx(input: {
    asOf: string; gainAccountId: string; lossAccountId: string;
  }): Observable<AccountingFxRevaluationResult>;
  getPeriods(): Observable<AccountingPeriod[]>;
  getCloseChecklist(input: { startDate: string; endDate: string }): Observable<AccountingCloseChecklist | null>;
  createCloseChecklist(input: { startDate: string; endDate: string }): Observable<AccountingCloseChecklist>;
  completeCloseChecklistTask(checklistId: string, taskId: string, note: string): Observable<AccountingCloseChecklist>;
  reviewCloseChecklistTask(
    checklistId: string,
    taskId: string,
    input: { decision: 'approve' | 'reject'; note: string },
  ): Observable<AccountingCloseChecklist>;
  closePeriod(input: { startDate: string; endDate: string }): Observable<AccountingPeriod>;
  reopenPeriod(id: string, reason: string): Observable<AccountingPeriod>;
  getCashFlowForecast(input: { asOf: string; horizonDays: number }): Observable<AccountingCashFlowForecast>;
  simulateFinancialScenario(input: {
    asOf: string; horizonDays: number; salesChangePercent: number;
    priceChangePercent: number; expenseChangePercent: number;
  }): Observable<AccountingFinancialScenario>;
  getReport(type: AccountingReportType, from: string, to: string): Observable<AccountingReport>;
}
