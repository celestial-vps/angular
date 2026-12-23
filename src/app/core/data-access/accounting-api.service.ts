import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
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
  AccountingPeriod,
  AccountingCloseChecklist,
  AccountingCashFlowForecast,
  AccountingFinancialScenario,
  AccountingFxRatesResponse,
  AccountingFxRevaluationResult,
  AccountingRecurringJournal,
  AccountingReport,
  AccountingReportType,
  AccountingParty,
  AccountingSettings,
  AccountingSettlementResult,
  AccountingWithholdingRegister,
  AccountingWithholdingRequest,
  VatInputInvoice,
  VatInputInvoiceRequest,
  VatReturnSummary
} from '../../features/admin/domain/models/accounting.models';
import { AccountingRepository } from '../../features/admin/domain/accounting-repository';

@Injectable({ providedIn: 'root' })
export class AccountingApiService implements AccountingRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/accounting';

  getPosSettings(): Observable<{ taxRate: string }> {
    return this.http.get<{ taxRate: string }>(`${this.baseUrl}/pos-settings`);
  }

  getDashboard(from: string, to: string): Observable<AccountingDashboard> {
    return this.http.get<AccountingDashboard>(`${this.baseUrl}/dashboard`, { params: this.range(from, to) });
  }

  listBankReconciliations(): Observable<AccountingBankReconciliation[]> {
    return this.http.get<AccountingBankReconciliation[]>(`${this.baseUrl}/bank-reconciliations`);
  }

  listBankReconciliationLines(reconciliationId: string): Observable<AccountingBankReconciliationReviewLine[]> {
    return this.http.get<AccountingBankReconciliationReviewLine[]>(
      `${this.baseUrl}/bank-reconciliations/${reconciliationId}/lines`
    );
  }

  matchBankReconciliationLine(reconciliationId: string, lineId: string, journalLineId: string): Observable<{
    reconciliationId: string;
    lineId: string;
    journalLineId: string;
    matchStatus: 'matched';
  }> {
    return this.http.post<{ reconciliationId: string; lineId: string; journalLineId: string; matchStatus: 'matched' }>(
      `${this.baseUrl}/bank-reconciliations/${reconciliationId}/lines/${lineId}/match`,
      { journalLineId }
    );
  }

  previewBankReconciliation(input: {
    accountId: string;
    statementReference: string;
    statementDate: string;
    lines: AccountingBankStatementLine[];
  }): Observable<AccountingBankReconciliationPreview> {
    return this.http.post<AccountingBankReconciliationPreview>(`${this.baseUrl}/bank-reconciliations/preview`, input);
  }

  saveBankReconciliation(input: {
    accountId: string;
    statementReference: string;
    statementDate: string;
    lines: AccountingBankStatementLine[];
  }): Observable<AccountingBankReconciliationPreview & { id: string; status: 'saved' }> {
    return this.http.post<AccountingBankReconciliationPreview & { id: string; status: 'saved' }>(
      `${this.baseUrl}/bank-reconciliations`,
      input
    );
  }

  getAccounts(): Observable<AccountingAccount[]> {
    return this.http.get<AccountingAccount[]>(`${this.baseUrl}/accounts`);
  }

  createAccount(input: Omit<AccountingAccount, 'id' | 'active' | 'system'>): Observable<AccountingAccount> {
    return this.http.post<AccountingAccount>(`${this.baseUrl}/accounts`, input);
  }

  updateAccount(id: string, input: { name?: string; active?: boolean }): Observable<AccountingAccount> {
    return this.http.patch<AccountingAccount>(`${this.baseUrl}/accounts/${id}`, input);
  }

  getJournals(from: string, to: string): Observable<AccountingJournal[]> {
    return this.http.get<AccountingJournal[]>(`${this.baseUrl}/journals`, { params: this.range(from, to) });
  }

  createJournal(input: AccountingJournalRequest): Observable<AccountingJournal> {
    return this.http.post<AccountingJournal>(`${this.baseUrl}/journals`, input);
  }
  reverseJournal(id: string, input: { entryDate: string; reason: string }): Observable<AccountingJournal> {
    return this.http.post<AccountingJournal>(`${this.baseUrl}/journals/${encodeURIComponent(id)}/reverse`, input);
  }

  getUnpostedJournalDrafts(): Observable<AccountingJournalDraft[]> {
    return this.http.get<AccountingJournalDraft[]>(`${this.baseUrl}/journal-drafts`);
  }

  createJournalDraft(input: AccountingJournalRequest): Observable<AccountingJournalDraft> {
    return this.http.post<AccountingJournalDraft>(`${this.baseUrl}/journal-drafts`, input);
  }

  postJournalDraft(id: string): Observable<AccountingJournal> {
    return this.http.post<AccountingJournal>(`${this.baseUrl}/journal-drafts/${id}/post`, {});
  }

  getRecurringJournals(): Observable<AccountingRecurringJournal[]> {
    return this.http.get<AccountingRecurringJournal[]>(`${this.baseUrl}/recurring-journals`);
  }

  createRecurringJournal(input: {
    name: string;
    description: string;
    startDate: string;
    endDate: string | null;
    dayOfMonth: number;
    lines: AccountingJournalRequest['lines'];
  }): Observable<AccountingRecurringJournal> {
    return this.http.post<AccountingRecurringJournal>(`${this.baseUrl}/recurring-journals`, input);
  }

  setRecurringJournalActive(id: string, active: boolean): Observable<AccountingRecurringJournal> {
    return this.http.patch<AccountingRecurringJournal>(`${this.baseUrl}/recurring-journals/${id}`, { active });
  }

  processDueRecurringJournals(asOf?: string): Observable<{
    asOf: string;
    posted: Array<{ templateId: string; periodDate: string; journalId: string }>;
    skipped: Array<{ templateId: string; periodDate: string; reason: string }>;
    failures: Array<{ templateId: string; periodDate: string; error: string }>;
  }> {
    return this.http.post<{
      asOf: string;
      posted: Array<{ templateId: string; periodDate: string; journalId: string }>;
      skipped: Array<{ templateId: string; periodDate: string; reason: string }>;
      failures: Array<{ templateId: string; periodDate: string; error: string }>;
    }>(`${this.baseUrl}/recurring-journals/process-due`, { asOf });
  }

  createOpeningBalance(input: AccountingJournalRequest): Observable<AccountingJournal> {
    return this.http.post<AccountingJournal>(`${this.baseUrl}/opening-balances`, input);
  }

  createCashTransaction(input: {
    entryDate: string; description: string; direction: 'receipt' | 'payment';
    counterpartAccountId: string; amount: string; paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
  }): Observable<AccountingJournal> {
    return this.http.post<AccountingJournal>(`${this.baseUrl}/cash-transactions`, input);
  }

  createExpense(input: {
    entryDate: string; description: string; accountId?: string;
    amount: string; paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
  }): Observable<AccountingJournal> {
    return this.http.post<AccountingJournal>(`${this.baseUrl}/expenses`, input);
  }

  getParties(kind: 'customer' | 'vendor'): Observable<AccountingParty[]> {
    return this.http.get<AccountingParty[]>(`${this.baseUrl}/parties/${kind}`);
  }

  getOpenItems(kind: AccountingOpenItemKind): Observable<AccountingOpenItem[]> {
    return this.http.get<AccountingOpenItem[]>(`${this.baseUrl}/open-items/${kind}`);
  }

  getPayablesAging(filter: { asOf?: string; vendorId?: string } = {}): Observable<AccountingPayablesAging> {
    let params = new HttpParams();
    if (filter.asOf) params = params.set('asOf', filter.asOf);
    if (filter.vendorId) params = params.set('vendorId', filter.vendorId);
    return this.http.get<AccountingPayablesAging>(`${this.baseUrl}/payables/aging`, { params });
  }

  getReceivablesAging(asOf?: string): Observable<AccountingReceivableAging> {
    const params = asOf ? new HttpParams().set('asOf', asOf) : undefined;
    return this.http.get<AccountingReceivableAging>(`${this.baseUrl}/receivables/aging`, { params });
  }

  recordReceivableFollowUp(id: string, input: {
    contactMethod: AccountingReceivableFollowUp['contactMethod'];
    note: string;
    nextFollowUpAt: string | null;
  }): Observable<AccountingReceivableFollowUp> {
    return this.http.post<AccountingReceivableFollowUp>(`${this.baseUrl}/open-items/${id}/follow-ups`, input);
  }

  createReceivable(input: {
    customerId: string; reference: string; description: string; issueDate: string;
    dueDate: string | null; total: string; taxAmount: string;
  }): Observable<AccountingOpenItem> {
    return this.http.post<AccountingOpenItem>(`${this.baseUrl}/receivables`, input);
  }

  settleOpenItem(id: string, input: {
    paidAt: string; amount: string; paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
    withholding?: AccountingWithholdingRequest | null;
  }): Observable<AccountingSettlementResult> {
    return this.http.post<AccountingSettlementResult>(`${this.baseUrl}/open-items/${id}/payments`, input);
  }
  getTaxWithholdings(period: string): Observable<AccountingWithholdingRegister> {
    return this.http.get<AccountingWithholdingRegister>(`${this.baseUrl}/tax-withholdings`, { params: { period } });
  }
  getVatReturn(period: string): Observable<VatReturnSummary> {
    return this.http.get<VatReturnSummary>(`${this.baseUrl}/vat/returns`, { params: { period } });
  }
  getVatInputInvoices(period: string, includeVoid = false): Observable<VatInputInvoice[]> {
    return this.http.get<VatInputInvoice[]>(`${this.baseUrl}/vat/input-invoices`, { params: { period, includeVoid } });
  }
  createVatInputInvoice(input: VatInputInvoiceRequest): Observable<VatInputInvoice> {
    return this.http.post<VatInputInvoice>(`${this.baseUrl}/vat/input-invoices`, input);
  }
  voidVatInputInvoice(id: string, reason: string): Observable<VatInputInvoice> {
    return this.http.patch<VatInputInvoice>(`${this.baseUrl}/vat/input-invoices/${encodeURIComponent(id)}/void`, { reason });
  }
  setWithholdingCertificate(id: string, certificateNumber: string): Observable<{ id: string; certificateNumber: string | null }> {
    return this.http.patch<{ id: string; certificateNumber: string | null }>(
      `${this.baseUrl}/tax-withholdings/${encodeURIComponent(id)}/certificate`, { certificateNumber });
  }

  getAssets(): Observable<AccountingAsset[]> {
    return this.http.get<AccountingAsset[]>(`${this.baseUrl}/assets`);
  }

  capitalizeAsset(id: string, input: {
    entryDate: string; paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
  }): Observable<AccountingJournal> {
    return this.http.post<AccountingJournal>(`${this.baseUrl}/assets/${id}/acquisitions`, input);
  }

  configureAsset(id: string, input: {
    residualValue: string; usefulLifeMonths: number; startDate: string;
  }): Observable<unknown> {
    return this.http.put(`${this.baseUrl}/assets/${id}/depreciation-schedule`, input);
  }

  postAssetDepreciation(id: string, input: { periodDate: string }): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/assets/${id}/depreciations`, input);
  }

  getSettings(): Observable<AccountingSettings> {
    return this.http.get<AccountingSettings>(`${this.baseUrl}/settings`);
  }

  updateSettings(input: AccountingSettings): Observable<AccountingSettings> {
    return this.http.patch<AccountingSettings>(`${this.baseUrl}/settings`, input);
  }

  getFxRates(currencyCode?: string): Observable<AccountingFxRatesResponse> {
    const params = currencyCode ? new HttpParams().set('currencyCode', currencyCode) : undefined;
    return this.http.get<AccountingFxRatesResponse>(`${this.baseUrl}/fx-rates`, { params });
  }

  saveFxRate(input: {
    currencyCode: string; effectiveDate: string; functionalUnitsPerUnit: number; source: string;
  }): Observable<AccountingFxRatesResponse['data'][number]> {
    return this.http.put<AccountingFxRatesResponse['data'][number]>(`${this.baseUrl}/fx-rates`, input);
  }

  revalueFx(input: {
    asOf: string; gainAccountId: string; lossAccountId: string;
  }): Observable<AccountingFxRevaluationResult> {
    return this.http.post<AccountingFxRevaluationResult>(`${this.baseUrl}/fx-revaluations`, input);
  }

  getPeriods(): Observable<AccountingPeriod[]> {
    return this.http.get<AccountingPeriod[]>(`${this.baseUrl}/periods`);
  }

  getCloseChecklist(input: { startDate: string; endDate: string }): Observable<AccountingCloseChecklist | null> {
    const params = new HttpParams().set('startDate', input.startDate).set('endDate', input.endDate);
    return this.http.get<AccountingCloseChecklist | null>(`${this.baseUrl}/periods/close-checklists`, { params });
  }

  createCloseChecklist(input: { startDate: string; endDate: string }): Observable<AccountingCloseChecklist> {
    return this.http.post<AccountingCloseChecklist>(`${this.baseUrl}/periods/close-checklists`, input);
  }

  completeCloseChecklistTask(
    checklistId: string,
    taskId: string,
    note: string,
  ): Observable<AccountingCloseChecklist> {
    return this.http.patch<AccountingCloseChecklist>(
      `${this.baseUrl}/periods/close-checklists/${checklistId}/tasks/${taskId}/complete`,
      { note },
    );
  }

  reviewCloseChecklistTask(
    checklistId: string,
    taskId: string,
    input: { decision: 'approve' | 'reject'; note: string },
  ): Observable<AccountingCloseChecklist> {
    return this.http.post<AccountingCloseChecklist>(
      `${this.baseUrl}/periods/close-checklists/${checklistId}/tasks/${taskId}/review`,
      input,
    );
  }

  closePeriod(input: { startDate: string; endDate: string }): Observable<AccountingPeriod> {
    return this.http.post<AccountingPeriod>(`${this.baseUrl}/periods/close`, input);
  }

  reopenPeriod(id: string, reason: string): Observable<AccountingPeriod> {
    return this.http.post<AccountingPeriod>(`${this.baseUrl}/periods/${id}/reopen`, { reason });
  }

  getCashFlowForecast(input: { asOf: string; horizonDays: number }): Observable<AccountingCashFlowForecast> {
    return this.http.get<AccountingCashFlowForecast>(`${this.baseUrl}/cash-flow/forecast`, {
      params: new HttpParams().set('asOf', input.asOf).set('horizonDays', input.horizonDays),
    });
  }

  simulateFinancialScenario(input: {
    asOf: string; horizonDays: number; salesChangePercent: number;
    priceChangePercent: number; expenseChangePercent: number;
  }): Observable<AccountingFinancialScenario> {
    const params = new HttpParams()
      .set('asOf', input.asOf)
      .set('horizonDays', input.horizonDays)
      .set('salesChangePercent', input.salesChangePercent)
      .set('priceChangePercent', input.priceChangePercent)
      .set('expenseChangePercent', input.expenseChangePercent);
    return this.http.get<AccountingFinancialScenario>(`${this.baseUrl}/financial-scenarios`, { params });
  }

  getReport(type: AccountingReportType, from: string, to: string): Observable<AccountingReport> {
    return this.http.get<AccountingReport>(`${this.baseUrl}/reports/${type}`, {
      params: this.range(from, to)
    });
  }

  private range(from: string, to: string): HttpParams {
    return new HttpParams().set('from', from).set('to', to);
  }
}
