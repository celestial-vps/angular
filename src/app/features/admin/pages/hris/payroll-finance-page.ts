import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import { HrisEmployee, HrisPayrollRun } from '../../domain/models/hris.models';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';

const firstOfNextMonth = (): string => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1)).toISOString().slice(0, 10);
};

@Component({
  selector: 'app-payroll-finance-page',
  imports: [CommonModule, FormsModule, UiAdminShell],
  templateUrl: './payroll-finance-page.html',
  styleUrl: './payroll-finance-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollFinancePage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = inject(HrisApiService);
  protected readonly runs = signal<HrisPayrollRun[]>([]);
  protected readonly entries = signal<Array<Record<string, unknown>>>([]);
  protected readonly payments = signal<Array<Record<string, unknown>>>([]);
  protected readonly budgets = signal<Array<Record<string, unknown>>>([]);
  protected readonly budgetActuals = signal<Array<Record<string, unknown>>>([]);
  protected readonly employees = signal<HrisEmployee[]>([]);
  protected readonly compensationChanges = signal<Array<Record<string, unknown>>>([]);
  protected readonly anomalies = signal<Array<Record<string, unknown>>>([]);
  protected readonly duplicatePayouts = signal<Array<Record<string, unknown>>>([]);
  protected readonly liabilities = signal<Array<Record<string, unknown>>>([]);
  protected readonly liabilityForecast = signal<Array<Record<string, unknown>>>([]);
  protected readonly closeChecklist = signal<Record<string, unknown> | null>(null);
  protected readonly closePackage = signal<Record<string, unknown> | null>(null);
  protected readonly journalReconciliation = signal<Record<string, unknown> | null>(null);
  protected readonly corrections = signal<Array<Record<string, unknown>>>([]);
  protected readonly reopenRequests = signal<Array<Record<string, unknown>>>([]);
  protected readonly reopenDraft = signal({ month: '', reason: '' });
  protected readonly periodComparison = signal<Array<Record<string, unknown>>>([]);
  protected readonly laborAnalytics = signal<Array<Record<string, unknown>>>([]);
  protected readonly turnoverAnalytics = signal<Array<Record<string, unknown>>>([]);
  protected readonly recruitmentAnalytics = signal<Array<Record<string, unknown>>>([]);
  protected readonly trainingAnalytics = signal<Array<Record<string, unknown>>>([]);
  protected readonly expenseAnalytics = signal<Array<Record<string, unknown>>>([]);
  protected readonly shiftWarnings = signal<Array<Record<string, unknown>>>([]);
  protected readonly trainingImpact = signal<Array<Record<string, unknown>>>([]);
  protected readonly overtimePatterns = signal<Array<Record<string, unknown>>>([]);
  protected readonly payrollForecast = signal<Record<string, unknown> | null>(null);
  protected readonly expiringDocuments = signal<Array<Record<string, unknown>>>([]);
  protected readonly payoutChangeRequests = signal<Array<Record<string, unknown>>>([]);
  protected readonly travelAdvances = signal<Array<Record<string, unknown>>>([]);
  protected readonly employeeLoans = signal<Array<Record<string, unknown>>>([]);
  protected readonly benefitPlans = signal<Array<Record<string, unknown>>>([]);
  protected readonly benefitInvoices = signal<Array<Record<string, unknown>>>([]);
  protected readonly expensePolicies = signal<Array<Record<string, unknown>>>([]);
  protected readonly preview = signal<Record<string, unknown> | null>(null);
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly error = signal('');
  protected readonly selectedRunId = signal('');
  protected readonly reversalReason = signal('');
  protected readonly statementTotal = signal<number | null>(null);
  protected readonly bankReference = signal('');
  protected readonly statementAmounts = signal<Record<string, number>>({});
  protected readonly periodFrom = signal(`${new Date().getFullYear()}-01-01`);
  protected readonly periodTo = signal(new Date().toISOString().slice(0, 10));
  protected readonly budgetDraft = signal({
    periodStart: `${new Date().getFullYear()}-01-01`, periodEnd: `${new Date().getFullYear()}-12-31`,
    branchCode: '', department: '', costCenterCode: '', payrollBudget: 0, headcountBudget: 0, trainingBudget: 0, recruitmentBudget: 0,
  });
  protected readonly compensationDraft = signal({ employeeId: '', newSalary: '', newAllowance: '', effectiveDate: firstOfNextMonth(), reason: '' });
  protected readonly raisePercent = signal(0);
  protected readonly raiseSimulation = signal<Record<string, unknown> | null>(null);
  protected readonly correctionDraft = signal({ description: '', reason: '', expenseAccountCode: '6000', payableAccountCode: '2000', amount: 0 });
  protected readonly accounts = signal<Record<string, string>>({
    salary: '6000', allowance: '6000', overtime: '6000', employer_contribution: '6000',
    employer_contribution_payable: '2100', employee_deductions: '2100', net_payable: '2000',
  });

  ngOnInit(): void {
    this.api.getPayrollRuns({ limit: 100 }).subscribe({ next: (page) => this.runs.set(page.data), error: (e) => this.fail(e) });
    this.api.getPayrollFinanceEntries().subscribe({ next: (items) => this.entries.set(items), error: (e) => this.fail(e) });
    this.loadBudgetData();
    this.api.getEmployees({ limit: 100 }).subscribe({ next: (page) => this.employees.set(page.data), error: (e) => this.fail(e) });
    this.loadCompensation();
    this.api.getDuplicatePayoutAccounts().subscribe({ next: (items) => this.duplicatePayouts.set(items), error: (e) => this.fail(e) });
    this.loadLiabilities();
    this.api.getPayrollCostForecast().subscribe({ next: (item) => this.payrollForecast.set(item), error: (e) => this.fail(e) });
    this.loadPeriodAnalytics();
    this.api.getExpiringHrDocuments().subscribe({ next: (items) => this.expiringDocuments.set(items), error: (e) => this.fail(e) });
    this.loadCorrections();
    this.loadReopenRequests();
    this.loadEmployeeFinance();
    this.api.getPayrollFinanceSettings().subscribe({
      next: (settings) => this.accounts.set({ ...this.accounts(), ...settings.component_accounts }),
      error: (e) => this.fail(e),
    });
  }

  protected money(value: unknown): string { return formatMoney(Number(value ?? 0)); }
  protected month(value: unknown): string {
    return typeof value === 'string' ? value.slice(0, 7) : '';
  }
  protected numberValue(value: unknown): number | null {
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  protected recordKey(first: unknown, second: unknown): string {
    return `${String(first ?? '')}:${String(second ?? '')}`;
  }
  protected setAccount(key: string, value: string): void { this.accounts.update((current) => ({ ...current, [key]: value })); }

  protected saveSettings(): void {
    this.busy.set(true); this.error.set('');
    this.api.savePayrollFinanceSettings({ componentAccounts: this.accounts(), allocationRules: {} }).subscribe({
      next: () => { this.busy.set(false); this.message.set('Pemetaan COA tersimpan.'); },
      error: (e) => { this.busy.set(false); this.fail(e); },
    });
  }

  protected loadPreview(): void {
    if (!this.selectedRunId()) return;
    this.busy.set(true); this.error.set('');
    this.api.previewPayrollJournal(this.selectedRunId()).subscribe({
      next: (value) => { this.preview.set(value); this.busy.set(false); },
      error: (e) => { this.busy.set(false); this.fail(e); },
    });
    this.api.getPayrollPayments(this.selectedRunId()).subscribe({ next: (items) => {
      this.payments.set(items);
      this.statementAmounts.set(Object.fromEntries(items.map((item) => [String(item['employee_id']), Number(item['net_pay'])])));
    }, error: (e) => this.fail(e) });
    this.api.getPayrollAnomalies(this.selectedRunId()).subscribe({ next: (items) => this.anomalies.set(items), error: (e) => this.fail(e) });
    this.api.getPayrollJournalReconciliation(this.selectedRunId()).subscribe({ next: (item) => this.journalReconciliation.set(item), error: (e) => this.fail(e) });
  }

  protected postJournal(): void {
    if (!this.selectedRunId()) return;
    this.busy.set(true); this.error.set('');
    this.api.postPayrollJournal(this.selectedRunId()).subscribe({
      next: () => { this.busy.set(false); this.message.set('Jurnal payroll berhasil diposting.'); this.refreshEntries(); },
      error: (e) => { this.busy.set(false); this.fail(e); },
    });
  }

  protected reverseJournal(): void {
    if (!this.selectedRunId() || this.reversalReason().trim().length < 5) return;
    this.busy.set(true); this.error.set('');
    this.api.reversePayrollJournal(this.selectedRunId(), this.reversalReason()).subscribe({
      next: () => { this.busy.set(false); this.message.set('Jurnal pembalik berhasil dibuat.'); this.reversalReason.set(''); this.refreshEntries(); },
      error: (e) => { this.busy.set(false); this.fail(e); },
    });
  }

  protected reconcileBank(): void {
    if (!this.selectedRunId() || this.statementTotal() === null) return;
    this.busy.set(true); this.error.set('');
    this.api.reconcilePayrollBank(this.selectedRunId(), { statementTotal: this.statementTotal()!, reference: this.bankReference() }).subscribe({
      next: (result) => { this.busy.set(false); this.message.set(`Rekonsiliasi: ${result['status']}.`); },
      error: (e) => { this.busy.set(false); this.fail(e); },
    });
  }

  protected setStatementAmount(employeeId: string, amount: number): void {
    this.statementAmounts.update((current) => ({ ...current, [employeeId]: amount }));
  }

  protected reconcileBankPerEmployee(): void {
    if (!this.selectedRunId() || !this.payments().length) return;
    const lines = this.payments().map((payment) => ({ employeeId: String(payment['employee_id']), statementAmount: this.statementAmounts()[String(payment['employee_id'])] ?? 0, reference: this.bankReference() }));
    this.api.reconcilePayrollBankLines(this.selectedRunId(), lines).subscribe({
      next: (result) => this.message.set(`Rekonsiliasi per karyawan: ${result['status']}.`), error: (e) => this.fail(e),
    });
  }

  protected setPaid(employeeId: string): void {
    if (!this.selectedRunId()) return;
    this.api.updatePayrollPaymentStatus(this.selectedRunId(), employeeId, { status: 'paid' }).subscribe({
      next: () => this.api.getPayrollPayments(this.selectedRunId()).subscribe({ next: (items) => this.payments.set(items) }),
      error: (e) => this.fail(e),
    });
  }

  protected updateBudget(key: string, value: string | number): void {
    this.budgetDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected loadBudgetData(): void {
    this.api.getWorkforceBudgets(this.periodFrom(), this.periodTo()).subscribe({ next: (rows) => this.budgets.set(rows), error: (e) => this.fail(e) });
    this.api.getWorkforceBudgetActuals(this.periodFrom(), this.periodTo()).subscribe({ next: (rows) => this.budgetActuals.set(rows), error: (e) => this.fail(e) });
  }

  protected saveBudget(): void {
    const draft = this.budgetDraft();
    if (!draft.department.trim()) return;
    this.busy.set(true); this.error.set('');
    this.api.saveWorkforceBudget(draft).subscribe({
      next: () => { this.busy.set(false); this.message.set('Anggaran tenaga kerja tersimpan sebagai draft.'); this.loadBudgetData(); },
      error: (e) => { this.busy.set(false); this.fail(e); },
    });
  }

  protected approveBudget(id: string): void {
    this.api.approveWorkforceBudget(id).subscribe({ next: () => this.loadBudgetData(), error: (e) => this.fail(e) });
  }

  protected updateCompensation(key: string, value: string): void {
    this.compensationDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected submitCompensation(): void {
    const input = this.compensationDraft();
    if (!input.employeeId || !input.reason.trim() || !input.newSalary) return;
    this.api.requestCompensationChange({ ...input, newAllowance: input.newAllowance || undefined }).subscribe({
      next: () => { this.message.set('Permintaan perubahan kompensasi diajukan. Persetujuan harus dilakukan pengguna lain.'); this.loadCompensation(); },
      error: (e) => this.fail(e),
    });
  }

  protected decideCompensation(item: Record<string, unknown>, decision: 'approved' | 'rejected'): void {
    this.api.decideCompensationChange(String(item['id']), decision).subscribe({ next: () => this.loadCompensation(), error: (e) => this.fail(e) });
  }

  protected runRaiseSimulation(): void {
    this.api.simulateSalaryRaise({ percent: this.raisePercent() }).subscribe({ next: (value) => this.raiseSimulation.set(value), error: (e) => this.fail(e) });
  }

  protected loadCompensation(): void {
    this.api.getCompensationChanges().subscribe({ next: (items) => this.compensationChanges.set(items), error: (e) => this.fail(e) });
  }

  protected loadLiabilities(): void {
    this.api.getPayrollLiabilities().subscribe({ next: (items) => this.liabilities.set(items), error: (e) => this.fail(e) });
    this.api.forecastPayrollLiabilities().subscribe({ next: (items) => this.liabilityForecast.set(items), error: (e) => this.fail(e) });
  }

  protected settleLiability(item: Record<string, unknown>): void {
    this.api.settlePayrollLiability(String(item['id']), { settledAmount: Number(item['amount']) }).subscribe({ next: () => this.loadLiabilities(), error: (e) => this.fail(e) });
  }

  protected loadCloseChecklist(): void {
    const run = this.runs().find((item) => item.id === this.selectedRunId());
    if (!run) return;
    this.api.getPayrollCloseChecklist(run.payrollMonth).subscribe({ next: (item) => this.closeChecklist.set(item), error: (e) => this.fail(e) });
  }

  protected setChecklistTask(task: Record<string, unknown>, complete: boolean): void {
    const checklist = this.closeChecklist();
    const run = this.runs().find((item) => item.id === this.selectedRunId());
    if (!checklist || !run) return;
    const tasks = (checklist['tasks'] as Array<Record<string, unknown>>).map((item) => ({ key: String(item['key']), complete: item['key'] === task['key'] ? complete : Boolean(item['complete']) }));
    this.api.updatePayrollCloseChecklist(run.payrollMonth, tasks).subscribe({ next: (value) => this.closeChecklist.set(value), error: (e) => this.fail(e) });
  }

  protected lockChecklist(): void {
    const run = this.runs().find((item) => item.id === this.selectedRunId());
    if (!run) return;
    this.api.lockPayrollCloseChecklist(run.payrollMonth).subscribe({ next: (value) => this.closeChecklist.set(value), error: (e) => this.fail(e) });
  }

  protected updateCorrection(key: string, value: string | number): void { this.correctionDraft.update((draft) => ({ ...draft, [key]: value })); }

  protected createCorrection(): void {
    if (!this.selectedRunId() || !this.correctionDraft().reason.trim() || this.correctionDraft().amount <= 0) return;
    const draft = this.correctionDraft();
    this.api.createPayrollCorrection(this.selectedRunId(), { description: draft.description || 'Koreksi payroll', reason: draft.reason, lines: [
      { accountCode: draft.expenseAccountCode, description: draft.description, debit: draft.amount, credit: 0 },
      { accountCode: draft.payableAccountCode, description: draft.description, debit: 0, credit: draft.amount },
    ] }).subscribe({ next: () => { this.message.set('Koreksi diajukan untuk persetujuan terpisah.'); this.loadCorrections(); }, error: (e) => this.fail(e) });
  }

  protected loadCorrections(): void { this.api.getPayrollCorrections().subscribe({ next: (items) => this.corrections.set(items), error: (e) => this.fail(e) }); }

  protected decideCorrection(item: Record<string, unknown>, decision: 'approved' | 'rejected'): void {
    this.api.decidePayrollCorrection(String(item['id']), decision).subscribe({ next: () => this.loadCorrections(), error: (e) => this.fail(e) });
  }

  protected postCorrection(item: Record<string, unknown>): void {
    this.api.postPayrollCorrection(String(item['id'])).subscribe({ next: () => this.loadCorrections(), error: (e) => this.fail(e) });
  }

  protected updateReopenDraft(key: string, value: string): void { this.reopenDraft.update((draft) => ({ ...draft, [key]: value })); }

  protected requestReopen(): void {
    const draft = this.reopenDraft();
    if (!draft.month || !draft.reason.trim()) return;
    this.api.requestPayrollPeriodReopen({ ...draft, month: `${draft.month}-01` }).subscribe({ next: () => { this.reopenDraft.set({ month: '', reason: '' }); this.loadReopenRequests(); }, error: (e) => this.fail(e) });
  }

  protected loadReopenRequests(): void { this.api.getPayrollPeriodReopenRequests().subscribe({ next: (items) => this.reopenRequests.set(items), error: (e) => this.fail(e) }); }

  protected decideReopen(item: Record<string, unknown>, decision: 'approved' | 'rejected'): void {
    this.api.decidePayrollPeriodReopen(String(item['id']), decision).subscribe({ next: () => this.loadReopenRequests(), error: (e) => this.fail(e) });
  }

  protected loadPeriodAnalytics(): void {
    const from = this.periodFrom(), to = this.periodTo();
    this.api.getPayrollPeriodComparison(from, to).subscribe({ next: (items) => this.periodComparison.set(items), error: (e) => this.fail(e) });
    this.api.getLaborCostAnalytics(from, to).subscribe({ next: (items) => this.laborAnalytics.set(items), error: (e) => this.fail(e) });
    this.api.getTurnoverAnalytics(from, to).subscribe({ next: (items) => this.turnoverAnalytics.set(items), error: (e) => this.fail(e) });
    this.api.getRecruitmentAnalytics(from, to).subscribe({ next: (items) => this.recruitmentAnalytics.set(items), error: (e) => this.fail(e) });
    this.api.getTrainingCostAnalytics(from, to).subscribe({ next: (items) => this.trainingAnalytics.set(items), error: (e) => this.fail(e) });
    this.api.getExpenseAnalytics(from, to).subscribe({ next: (items) => this.expenseAnalytics.set(items), error: (e) => this.fail(e) });
    this.api.getTrainingKpiImpact(from, to).subscribe({ next: (items) => this.trainingImpact.set(items), error: (e) => this.fail(e) });
    this.api.getOvertimePatterns(from, to).subscribe({ next: (items) => this.overtimePatterns.set(items), error: (e) => this.fail(e) });
    this.api.getShiftCoverageAnalytics(from, to).subscribe({ next: () => undefined, error: (e) => this.fail(e) });
    this.api.getShiftBudgetWarnings(from, to).subscribe({ next: (items) => this.shiftWarnings.set(items), error: (e) => this.fail(e) });
  }

  protected loadClosePackage(): void {
    if (!this.selectedRunId()) return;
    this.api.getPayrollClosePackage(this.selectedRunId()).subscribe({ next: (item) => this.closePackage.set(item), error: (e) => this.fail(e) });
  }

  protected downloadFinanceAudit(): void {
    if (!this.selectedRunId()) return;
    this.api.exportPayrollFinanceAudit(this.selectedRunId()).subscribe({ next: (blob) => {
      const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url;
      link.download = `payroll-audit-${this.selectedRunId()}.csv`; link.click(); URL.revokeObjectURL(url);
    }, error: (e) => this.fail(e) });
  }

  protected loadEmployeeFinance(): void {
    this.api.getPayoutAccountChangeRequests().subscribe({ next: (items) => this.payoutChangeRequests.set(items), error: (e) => this.fail(e) });
    this.api.getTravelAdvances().subscribe({ next: (items) => this.travelAdvances.set(items), error: (e) => this.fail(e) });
    this.api.getEmployeeLoans().subscribe({ next: (items) => this.employeeLoans.set(items), error: (e) => this.fail(e) });
    this.api.getBenefitPlans().subscribe({ next: (items) => this.benefitPlans.set(items), error: (e) => this.fail(e) });
    this.api.getBenefitInvoices().subscribe({ next: (items) => this.benefitInvoices.set(items), error: (e) => this.fail(e) });
    this.api.getExpensePolicies().subscribe({ next: (items) => this.expensePolicies.set(items), error: (e) => this.fail(e) });
  }

  protected decidePayoutChange(item: Record<string, unknown>, decision: 'approved' | 'rejected'): void {
    this.api.decidePayoutAccountChange(String(item['id']), decision).subscribe({ next: () => this.loadEmployeeFinance(), error: (e) => this.fail(e) });
  }

  protected decideLoan(item: Record<string, unknown>, decision: 'approved' | 'rejected'): void {
    this.api.decideEmployeeLoan(String(item['id']), decision).subscribe({ next: () => this.loadEmployeeFinance(), error: (e) => this.fail(e) });
  }

  protected decideAdvance(item: Record<string, unknown>, decision: 'approved' | 'rejected' | 'paid'): void {
    this.api.decideTravelAdvance(String(item['id']), decision).subscribe({ next: () => this.loadEmployeeFinance(), error: (e) => this.fail(e) });
  }

  protected markBenefitInvoicePaid(item: Record<string, unknown>): void {
    this.api.markBenefitInvoicePaid(String(item['id']), String(item['vendor_reference'])).subscribe({ next: () => this.loadEmployeeFinance(), error: (e) => this.fail(e) });
  }

  private refreshEntries(): void {
    this.api.getPayrollFinanceEntries().subscribe({ next: (items) => this.entries.set(items) });
  }

  private fail(error: unknown): void { this.error.set(apiErrorMessage(error, 'Data payroll-keuangan gagal dimuat.')); }

  protected logout(): void {
    this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']), error: () => void this.router.navigate(['/login']) });
  }
}
