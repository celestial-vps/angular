import { DatePipe, JsonPipe, UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, map, Observable } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import {
  AccountingAccount,
  AccountingAccountType,
  AccountingAsset,
  AccountingBankReconciliation,
  AccountingBankReconciliationPreview,
  AccountingBankReconciliationReviewLine,
  AccountingBankStatementLine,
  AccountingDashboard,
  AccountingJournal,
  AccountingJournalDraft,
  AccountingJournalRequest,
  AccountingOpenItem,
  AccountingOpenItemKind,
  AccountingReceivableAging,
  AccountingReceivableFollowUp,
  AccountingPeriod,
  AccountingCloseChecklist,
  AccountingCloseChecklistTask,
  AccountingCashFlowForecast,
  AccountingFinancialScenario,
  AccountingFxRate,
  AccountingFxRevaluationResult,
  AccountingRecurringJournal,
  AccountingReport,
  AccountingReportType,
  AccountingParty,
  AccountingSettings
} from '../../domain/models/accounting.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { downloadCsv } from '../../../../shared/utils/csv-export';
import { formatMoney } from '../../../../shared/utils/format-money';
import { estimatePph23, Pph23Category, PPH23_CATEGORY_OPTIONS } from '../../../../shared/utils/pph23';
import { downloadXlsx, readSpreadsheetFile } from '../../../../shared/utils/spreadsheet';
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';
import { importSpreadsheetRows } from '../../../../shared/utils/spreadsheet-import';

type AccountingMappingKey = Exclude<keyof AccountingSettings, 'paymentMethods' | 'taxRate' | 'functionalCurrency'>;
interface JournalLineDraft {
  accountId: string;
  description: string;
  debit: number | null;
  credit: number | null;
}

const localDate = (date = new Date()): string => {
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const reportBySection: Record<string, AccountingReportType> = {
  'cash-bank': 'cash-flow',
  sales: 'sales',
  purchases: 'purchases',
  inventory: 'inventory',
  receivables: 'receivables',
  payables: 'payables',
  expenses: 'income-statement',
  assets: 'balance-sheet',
  tax: 'tax',
  'income-statement': 'income-statement',
  'profit-loss': 'income-statement',
  'balance-sheet': 'balance-sheet',
  'cash-flow': 'cash-flow',
  'general-ledger': 'general-ledger',
  'trial-balance': 'trial-balance',
};

const sectionTitles: Record<string, { title: string; description: string }> = {
  dashboard: { title: 'Dashboard Akuntansi', description: 'Ringkasan kondisi keuangan berdasarkan jurnal yang sudah diposting.' },
  accounts: { title: 'Daftar Akun', description: 'Kelola akun kas, bank, pendapatan, beban, aset, kewajiban, dan modal.' },
  journals: { title: 'Jurnal Umum', description: 'Catat jurnal manual dan tinjau jurnal yang berasal dari transaksi POS.' },
  'opening-balances': { title: 'Saldo Awal', description: 'Masukkan saldo awal akun sebagai jurnal umum yang seimbang.' },
  'cash-bank': { title: 'Kas & Bank', description: 'Catat penerimaan dan pengeluaran kas atau bank.' },
  receivables: { title: 'Piutang Usaha', description: 'Buat tagihan pelanggan dan catat penerimaannya.' },
  payables: { title: 'Utang Usaha', description: 'Pantau tagihan pembelian dan catat pembayaran supplier.' },
  expenses: { title: 'Beban Operasional', description: 'Catat beban dan akun pembayaran secara langsung ke jurnal.' },
  assets: { title: 'Aset Tetap', description: 'Atur umur manfaat aset dan posting penyusutan bulanan.' },
  close: { title: 'Tutup Buku', description: 'Kunci periode akuntansi agar jurnal baru tidak dapat dicatat pada periode tersebut.' },
  'cash-flow-forecast': { title: 'Prakiraan Arus Kas', description: 'Estimasi saldo kas dari pola historis dan tagihan yang belum lunas.' },
  'recurring-journals': { title: 'Jurnal Berulang', description: 'Jadwalkan jurnal bulanan dan tinjau status posting secara idempoten.' },
  settings: { title: 'Pengaturan Akuntansi', description: 'Petakan akun untuk penjualan, persediaan, pajak, dan metode pembayaran.' },
};

const emptyLine = (): JournalLineDraft => ({ accountId: '', description: '', debit: null, credit: null });
const accountImportColumns: SpreadsheetImportColumn[] = [
  { key: 'code', label: 'Kode Akun', required: true },
  { key: 'name', label: 'Nama Akun', required: true },
  { key: 'type', label: 'Jenis Akun', required: true },
  { key: 'normalBalance', label: 'Saldo Normal', required: true },
];
const journalImportColumns: SpreadsheetImportColumn[] = [
  { key: 'entryDate', label: 'Tanggal Jurnal', required: true, type: 'date' },
  { key: 'description', label: 'Keterangan Jurnal', required: true },
  { key: 'accountCode', label: 'Kode Akun', required: true },
  { key: 'lineDescription', label: 'Keterangan Baris' },
  { key: 'debit', label: 'Debit', type: 'number' },
  { key: 'credit', label: 'Kredit', type: 'number' },
];
const cashImportColumns: SpreadsheetImportColumn[] = [
  { key: 'entryDate', label: 'Tanggal', required: true, type: 'date' },
  { key: 'direction', label: 'Jenis Transaksi', required: true },
  { key: 'description', label: 'Keterangan', required: true },
  { key: 'counterpartAccountCode', label: 'Kode Akun Lawan', required: true },
  { key: 'amount', label: 'Jumlah', required: true, type: 'number' },
  { key: 'paymentMethod', label: 'Metode Pembayaran', required: true },
];
const expenseImportColumns: SpreadsheetImportColumn[] = [
  { key: 'entryDate', label: 'Tanggal', required: true, type: 'date' },
  { key: 'description', label: 'Keterangan', required: true },
  { key: 'accountCode', label: 'Kode Akun Beban' },
  { key: 'amount', label: 'Jumlah', required: true, type: 'number' },
  { key: 'paymentMethod', label: 'Metode Pembayaran', required: true },
];
const receivableImportColumns: SpreadsheetImportColumn[] = [
  { key: 'customerName', label: 'Nama Pelanggan', required: true },
  { key: 'reference', label: 'Nomor Tagihan', required: true },
  { key: 'description', label: 'Keterangan', required: true },
  { key: 'issueDate', label: 'Tanggal Tagihan', required: true, type: 'date' },
  { key: 'dueDate', label: 'Jatuh Tempo', type: 'date' },
  { key: 'total', label: 'Total Tagihan', required: true, type: 'number' },
  { key: 'taxAmount', label: 'Pajak Termasuk Total', type: 'number' },
];
const today = new Date();
const firstOfMonth = localDate(new Date(today.getFullYear(), today.getMonth(), 1));

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, JsonPipe, UiAdminShell, UiButton, UiFormField, UpperCasePipe, SpreadsheetImport],
  selector: 'app-accounting-page',
  styleUrl: './accounting-page.scss',
  templateUrl: './accounting-page.html',
})
export class AccountingPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly accounting = inject(ACCOUNTING_REPOSITORY);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly formatMoney = formatMoney;
  protected readonly section = signal('dashboard');
  protected readonly fromDate = signal(firstOfMonth);
  protected readonly toDate = signal(localDate());
  protected readonly dashboard = signal<AccountingDashboard | null>(null);
  protected readonly accounts = signal<AccountingAccount[]>([]);
  protected readonly accountNameDrafts = signal<Record<string, string>>({});
  protected readonly journals = signal<AccountingJournal[]>([]);
  protected readonly unpostedJournalDrafts = signal<AccountingJournalDraft[]>([]);
  protected readonly report = signal<AccountingReport | null>(null);
  protected readonly settings = signal<AccountingSettings | null>(null);
  protected readonly fxRates = signal<AccountingFxRate[]>([]);
  protected readonly fxRateDraft = signal({
    currencyCode: 'USD',
    effectiveDate: localDate(),
    functionalUnitsPerUnit: '',
    source: 'manual'
  });
  protected readonly fxRevaluationDraft = signal({
    asOf: localDate(),
    gainAccountId: '',
    lossAccountId: ''
  });
  protected readonly fxRevaluationResult = signal<AccountingFxRevaluationResult | null>(null);
  protected readonly periods = signal<AccountingPeriod[]>([]);
  protected readonly closeChecklist = signal<AccountingCloseChecklist | null>(null);
  protected readonly closeChecklistNotes = signal<Record<string, string>>({});
  protected readonly cashFlowForecast = signal<AccountingCashFlowForecast | null>(null);
  protected readonly financialScenario = signal<AccountingFinancialScenario | null>(null);
  protected readonly recurringJournals = signal<AccountingRecurringJournal[]>([]);
  protected readonly bankReconciliations = signal<AccountingBankReconciliation[]>([]);
  protected readonly expandedBankReconciliationId = signal('');
  protected readonly bankReconciliationLines = signal<AccountingBankReconciliationReviewLine[]>([]);
  protected readonly bankMatchChoices = signal<Record<string, string>>({});
  protected readonly bankReconciliationPreview = signal<AccountingBankReconciliationPreview | null>(null);
  protected readonly bankStatementInput = signal({
    accountId: '',
    statementReference: '',
    statementDate: localDate(),
  });
  protected readonly bankStatementLines = signal<AccountingBankStatementLine[]>([]);
  protected readonly recurringJournalDraft = signal({
    name: '',
    description: '',
    startDate: localDate(),
    endDate: '',
    dayOfMonth: 1,
  });
  protected readonly parties = signal<AccountingParty[]>([]);
  protected readonly openItems = signal<AccountingOpenItem[]>([]);
  protected readonly receivablesAging = signal<AccountingReceivableAging | null>(null);
  protected readonly selectedOpenItem = computed(() =>
    this.openItems().find((item) => item.id === this.selectedOpenItemId()) ?? null,
  );
  protected readonly followUpDraft = signal({
    contactMethod: 'phone' as AccountingReceivableFollowUp['contactMethod'],
    note: '',
    nextFollowUpAt: '',
  });
  protected readonly assets = signal<AccountingAsset[]>([]);
  protected readonly selectedAsset = computed(() =>
    this.assets().find((asset) => asset.id === this.assetDraft().equipmentId) ?? null,
  );
  protected readonly selectedReport = signal<AccountingReportType>('income-statement');
  protected readonly accountDraft = signal({
    code: '',
    name: '',
    type: 'asset' as AccountingAccountType,
    normalBalance: 'debit' as 'debit' | 'credit',
  });
  protected readonly journalDate = signal(localDate());
  protected readonly journalDescription = signal('');
  protected readonly journalCurrencyCode = signal('IDR');
  protected readonly journalExchangeRate = signal('');
  protected readonly journalLines = signal<JournalLineDraft[]>([emptyLine(), emptyLine()]);
  protected readonly closeStartDate = signal(firstOfMonth);
  protected readonly closeEndDate = signal(localDate());
  protected readonly reopenReason = signal('');
  protected readonly forecastAsOf = signal(localDate());
  protected readonly forecastHorizonDays = signal(90);
  protected readonly scenarioDraft = signal({
    salesChangePercent: 0,
    priceChangePercent: 0,
    expenseChangePercent: 0,
  });
  protected readonly openingDate = signal(localDate());
  protected readonly cashDraft = signal({
    entryDate: localDate(), description: '', direction: 'receipt' as 'receipt' | 'payment',
    counterpartAccountId: '', amount: '', paymentMethod: 'cash' as AccountingPaymentMethod,
  });
  protected readonly expenseDraft = signal({
    entryDate: localDate(), description: '', accountId: '',
    amount: '', paymentMethod: 'cash' as AccountingPaymentMethod,
  });
  protected readonly receivableDraft = signal({
    customerId: '', reference: '', description: '', issueDate: localDate(),
    dueDate: '', total: '', taxAmount: '0',
  });
  protected readonly selectedOpenItemId = signal('');
  protected readonly paymentDraft = signal({
    paidAt: localDate(), amount: '', paymentMethod: 'cash' as AccountingPaymentMethod,
    withhold: false, pph23Category: 'services' as Pph23Category, pph23Base: '', pph23ObjectCode: '',
  });
  protected readonly pph23Options = PPH23_CATEGORY_OPTIONS;
  /** Estimate before saving; the API returns the actual amount (doubled when the vendor has no NPWP/NIK). */
  protected readonly pph23Estimate = computed(() => {
    const draft = this.paymentDraft();
    const base = Number(draft.pph23Base || draft.amount);
    const estimate = estimatePph23(draft.pph23Category, base);
    return { ...estimate, net: Math.max(0, Number(draft.amount) - estimate.amount) };
  });
  protected readonly assetDraft = signal({
    equipmentId: '', residualValue: '0', usefulLifeMonths: 36,
    entryDate: localDate(), paymentMethod: 'cash' as AccountingPaymentMethod,
    startDate: localDate(), periodMonth: firstOfMonth.slice(0, 7),
  });
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly importing = signal(false);
  protected readonly accountImportColumns = accountImportColumns;
  protected readonly journalImportColumns = journalImportColumns;
  protected readonly cashImportColumns = cashImportColumns;
  protected readonly expenseImportColumns = expenseImportColumns;
  protected readonly receivableImportColumns = receivableImportColumns;

  protected readonly pageTitle = computed(
    () => sectionTitles[this.section()]?.title ?? this.reportTitle(this.section()),
  );
  protected readonly pageDescription = computed(
    () => sectionTitles[this.section()]?.description ?? 'Laporan keuangan berdasarkan jurnal akuntansi.',
  );
  protected readonly reportType = computed(() =>
    this.section() === 'reports' ? this.selectedReport() : (reportBySection[this.section()] ?? 'income-statement'),
  );
  protected readonly reportRows = computed(() => {
    const report = this.report();
    if (!report) return [];
    const rawRows = Array.isArray(report['data'])
      ? report['data']
      : Array.isArray(report['entries'])
        ? report['entries']
        : [];
    return rawRows.flatMap((raw): Array<Record<string, unknown>> => {
      if (!raw || typeof raw !== 'object') return [];
      const row = raw as Record<string, unknown>;
      if (Array.isArray(row['lines'])) {
        return row['lines'].map((rawLine) => {
          const line = rawLine as Record<string, unknown>;
          return {
            tanggal: row['entryDate'],
            jurnal: row['description'],
            akun: line['accountName'],
            kode: line['accountCode'],
            debit: line['debit'],
            kredit: line['credit'],
          };
        });
      }
      return [row];
    });
  });
  protected readonly reportColumns = computed(() => Object.keys(this.reportRows()[0] ?? {}));
  protected readonly journalBalanced = computed(() => {
    const lines = this.journalLines();
    const debit = lines.reduce((sum, line) => sum + Math.round((line.debit ?? 0) * 100), 0);
    const credit = lines.reduce((sum, line) => sum + Math.round((line.credit ?? 0) * 100), 0);
    return lines.length >= 2 && debit > 0 && debit === credit &&
      lines.every((line) => (line.debit ?? 0) >= 0 && (line.credit ?? 0) >= 0 && !((line.debit ?? 0) > 0 && (line.credit ?? 0) > 0));
  });

  protected readonly accountMappingFields: Array<{ key: AccountingMappingKey; label: string }> = [
    { key: 'salesRevenue', label: 'Pendapatan penjualan' },
    { key: 'inventory', label: 'Persediaan' },
    { key: 'cogs', label: 'Harga pokok penjualan' },
    { key: 'taxPayable', label: 'Utang pajak' },
    { key: 'receivables', label: 'Piutang usaha' },
    { key: 'payables', label: 'Utang usaha' },
    { key: 'operatingExpense', label: 'Beban operasional' },
    { key: 'inventoryLossExpense', label: 'Beban penghapusan persediaan' },
    { key: 'fixedAssets', label: 'Aset tetap' },
    { key: 'depreciationExpense', label: 'Beban penyusutan' },
    { key: 'accumulatedDepreciation', label: 'Akumulasi penyusutan' },
    { key: 'retainedEarnings', label: 'Laba ditahan' },
    { key: 'customerStoreCreditLiability', label: 'Liabilitas store credit pelanggan' },
    { key: 'pph23Payable', label: 'Utang PPh 23 (dipotong dari pemasok)' },
  ];

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.section.set(params.get('section') ?? 'dashboard');
      this.loadSection();
    });
  }

  protected loadSection(): void {
    const section = this.section();
    this.errorMessage.set('');
    if (section === 'dashboard') {
      this.loading.set(true);
      this.accounting.getDashboard(this.fromDate(), this.toDate()).subscribe({
        next: (result) => { this.dashboard.set(result); this.loading.set(false); },
        error: (error: unknown) => this.fail(error, 'Dashboard akuntansi gagal dimuat.'),
      });
    } else if (section === 'accounts') {
      this.loadAccounts();
    } else if (section === 'journals' || section === 'opening-balances') {
      this.loading.set(true);
      forkJoin({
        accounts: this.accounting.getAccounts(),
        journals: this.accounting.getJournals(this.fromDate(), this.toDate()),
        journalDrafts: this.accounting.getUnpostedJournalDrafts(),
        settings: this.accounting.getSettings(),
      }).subscribe({
        next: (result) => {
          this.accounts.set(result.accounts);
          this.journals.set(result.journals);
          this.unpostedJournalDrafts.set(result.journalDrafts);
          this.settings.set(result.settings);
          this.journalCurrencyCode.set(result.settings.functionalCurrency);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Jurnal akuntansi gagal dimuat.'),
      });
    } else if (section === 'settings') {
      this.loading.set(true);
      forkJoin({
        accounts: this.accounting.getAccounts(),
        settings: this.accounting.getSettings(),
        fxRates: this.accounting.getFxRates(),
      }).subscribe({
        next: (result) => {
          this.accounts.set(result.accounts);
          this.settings.set(result.settings);
          this.fxRates.set(result.fxRates.data);
          this.journalCurrencyCode.set(result.settings.functionalCurrency);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Pengaturan akuntansi gagal dimuat.'),
      });
    } else if (section === 'close') {
      this.loading.set(true);
      forkJoin({
        periods: this.accounting.getPeriods(),
        checklist: this.accounting.getCloseChecklist({
          startDate: this.closeStartDate(),
          endDate: this.closeEndDate(),
        }),
      }).subscribe({
        next: (result) => {
          this.periods.set(result.periods);
          this.setCloseChecklist(result.checklist);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Periode dan checklist akuntansi gagal dimuat.'),
      });
    } else if (section === 'cash-flow-forecast') {
      this.loadCashFlowForecast();
    } else if (section === 'recurring-journals') {
      this.loading.set(true);
      forkJoin({
        accounts: this.accounting.getAccounts(),
        templates: this.accounting.getRecurringJournals(),
      }).subscribe({
        next: (result) => {
          this.accounts.set(result.accounts);
          this.recurringJournals.set(result.templates);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Jurnal berulang gagal dimuat.'),
      });
    } else if (section === 'cash-bank' || section === 'expenses') {
      this.loading.set(true);
      const requests = {
        accounts: this.accounting.getAccounts(),
        journals: this.accounting.getJournals(this.fromDate(), this.toDate()),
        ...(section === 'cash-bank' ? { bankReconciliations: this.accounting.listBankReconciliations() } : {}),
      };
      forkJoin(requests).subscribe({
        next: (result) => {
          this.accounts.set(result.accounts);
          this.journals.set(result.journals);
          if ('bankReconciliations' in result) this.bankReconciliations.set(result.bankReconciliations ?? []);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Transaksi kas dan jurnal gagal dimuat.'),
      });
    } else if (section === 'receivables' || section === 'payables') {
      const kind: AccountingOpenItemKind = section === 'receivables' ? 'receivable' : 'payable';
      const partyKind = kind === 'receivable' ? 'customer' : 'vendor';
      this.loading.set(true);
      const requests = {
        parties: this.accounting.getParties(partyKind),
        items: this.accounting.getOpenItems(kind),
        ...(kind === 'receivable' ? { aging: this.accounting.getReceivablesAging() } : {}),
      };
      forkJoin(requests).subscribe({
        next: (result) => {
          this.parties.set(result.parties);
          this.openItems.set(result.items);
          if ('aging' in result) this.receivablesAging.set(result.aging ?? null);
          else this.receivablesAging.set(null);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Daftar piutang/utang gagal dimuat.'),
      });
    } else if (section === 'assets') {
      this.loading.set(true);
      this.accounting.getAssets().subscribe({
        next: (result) => { this.assets.set(result); this.loading.set(false); },
        error: (error: unknown) => this.fail(error, 'Daftar aset tetap gagal dimuat.'),
      });
    } else {
      this.loadReport();
    }
  }

  protected loadReport(): void {
    if (this.fromDate() > this.toDate()) {
      this.errorMessage.set('Tanggal awal tidak boleh melewati tanggal akhir.');
      return;
    }
    this.loading.set(true);
    this.accounting.getReport(this.reportType(), this.fromDate(), this.toDate()).subscribe({
      next: (result) => { this.report.set(result); this.loading.set(false); },
      error: (error: unknown) => this.fail(error, 'Laporan akuntansi gagal dimuat.'),
    });
  }

  protected selectReport(type: AccountingReportType): void {
    this.selectedReport.set(type);
    this.loadReport();
  }

  protected exportReportCsv(): void {
    downloadCsv(
      `accounting-${this.reportType()}-${this.fromDate()}-${this.toDate()}.csv`,
      this.reportExportRows(),
    );
  }

  protected async exportReportXlsx(): Promise<void> {
    try {
      await downloadXlsx(
        `accounting-${this.reportType()}-${this.fromDate()}-${this.toDate()}.xlsx`,
        [{ name: 'Akuntansi', rows: this.reportExportRows() }],
      );
    } catch (error: unknown) {
      this.fail(error, 'Ekspor Excel laporan akuntansi gagal.');
    }
  }

  private reportExportRows(): Record<string, unknown>[] {
    const rows = this.reportRows();
    const report = this.report();
    if (rows.length) return rows;
    if (!report) return [];
    const summary = Object.fromEntries(
      ['revenue', 'expenses', 'netProfit', 'assets', 'liabilities', 'equity', 'netIncome',
        'inflow', 'outflow', 'netCashFlow', 'totalValue', 'count']
        .filter((key) => report[key] !== undefined)
        .map((key) => [key, report[key]]),
    );
    return Object.keys(summary).length ? [summary] : [];
  }

  protected updateAccountDraft<K extends keyof ReturnType<typeof this.accountDraft>>(key: K, value: ReturnType<typeof this.accountDraft>[K]): void {
    this.accountDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateAccountType(type: AccountingAccountType): void {
    this.accountDraft.update((draft) => ({
      ...draft,
      type,
      normalBalance: type === 'asset' || type === 'expense' ? 'debit' : 'credit',
    }));
  }

  protected createAccount(): void {
    const draft = this.accountDraft();
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.createAccount(draft).subscribe({
      next: () => {
        this.successMessage.set('Akun berhasil ditambahkan.');
        this.accountDraft.set({ code: '', name: '', type: 'asset', normalBalance: 'debit' });
        this.saving.set(false);
        this.loadAccounts();
      },
      error: (error: unknown) => this.fail(error, 'Akun gagal ditambahkan.'),
    });
  }

  protected toggleAccount(account: AccountingAccount): void {
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.updateAccount(account.id, { active: !account.active }).subscribe({
      next: () => {
        this.successMessage.set(account.active ? 'Akun berhasil dinonaktifkan.' : 'Akun berhasil diaktifkan.');
        this.saving.set(false);
        this.loadAccounts();
      },
      error: (error: unknown) => this.fail(error, 'Status akun gagal diperbarui.'),
    });
  }

  protected accountNameDraft(account: AccountingAccount): string {
    return this.accountNameDrafts()[account.id] ?? account.name;
  }

  protected updateAccountNameDraft(accountId: string, name: string): void {
    this.accountNameDrafts.update((drafts) => ({ ...drafts, [accountId]: name }));
  }

  protected saveAccountName(account: AccountingAccount): void {
    const name = this.accountNameDraft(account).trim();
    if (!name || name === account.name) return;
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.updateAccount(account.id, { name }).subscribe({
      next: () => {
        this.successMessage.set('Nama akun berhasil diperbarui.');
        this.accountNameDrafts.update((drafts) => {
          const next = { ...drafts };
          delete next[account.id];
          return next;
        });
        this.saving.set(false);
        this.loadAccounts();
      },
      error: (error: unknown) => this.fail(error, 'Nama akun gagal diperbarui.'),
    });
  }

  protected updateJournalLine<K extends keyof JournalLineDraft>(index: number, key: K, value: JournalLineDraft[K]): void {
    this.journalLines.update((lines) => lines.map((line, current) => current === index ? { ...line, [key]: value } : line));
  }

  protected updateFxRateDraft(
    key: 'currencyCode' | 'effectiveDate' | 'functionalUnitsPerUnit' | 'source',
    value: string,
  ): void {
    this.fxRateDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateFxRevaluationDraft(
    key: 'asOf' | 'gainAccountId' | 'lossAccountId',
    value: string,
  ): void {
    this.fxRevaluationDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected setFunctionalCurrency(currencyCode: string): void {
    this.settings.update((settings) => settings ? { ...settings, functionalCurrency: currencyCode } : settings);
  }

  protected saveFxRate(): void {
    const draft = this.fxRateDraft();
    const functionalUnitsPerUnit = Number(draft.functionalUnitsPerUnit);
    if (!/^[A-Z]{3}$/.test(draft.currencyCode) || !draft.effectiveDate ||
        !Number.isFinite(functionalUnitsPerUnit) || functionalUnitsPerUnit <= 0 ||
        !draft.source.trim()) {
      this.errorMessage.set('Lengkapi mata uang, tanggal efektif, kurs positif, dan sumber kurs.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.saveFxRate({ ...draft, functionalUnitsPerUnit, source: draft.source.trim() })
      .subscribe({
        next: (rate) => {
          this.fxRates.update((rates) => [
            rate,
            ...rates.filter((existing) =>
              !(existing.currencyCode === rate.currencyCode && existing.effectiveDate === rate.effectiveDate)),
          ].sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate)));
          this.successMessage.set(`Kurs ${rate.currencyCode} berhasil disimpan.`);
          this.saving.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Kurs mata uang gagal disimpan.'),
      });
  }

  protected revalueFx(): void {
    const draft = this.fxRevaluationDraft();
    if (!draft.asOf || !draft.gainAccountId || !draft.lossAccountId ||
        draft.gainAccountId === draft.lossAccountId) {
      this.errorMessage.set('Pilih tanggal revaluasi serta akun pendapatan dan beban selisih kurs yang berbeda.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.revalueFx(draft).subscribe({
      next: (result) => {
        this.fxRevaluationResult.set(result);
        this.successMessage.set(result.status === 'already_revalued'
          ? `Revaluasi tanggal ${result.asOf} sudah pernah diposting ke jurnal ${result.journalId}.`
          : `Revaluasi diposting ke jurnal ${result.journalId}.`);
        this.saving.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Revaluasi kurs gagal diproses.'),
    });
  }

  protected addJournalLine(): void {
    this.journalLines.update((lines) => [...lines, emptyLine()]);
  }

  protected removeJournalLine(index: number): void {
    this.journalLines.update((lines) => lines.filter((_line, current) => current !== index));
  }

  protected createJournal(asDraft = false): void {
    if (!this.journalBalanced()) {
      this.errorMessage.set('Jurnal harus memiliki minimal dua baris dengan total debit dan kredit yang seimbang.');
      return;
    }
    const enteredExchangeRate = this.journalExchangeRate().trim();
    if (this.journalCurrencyCode() !== (this.settings()?.functionalCurrency ?? 'IDR') &&
        enteredExchangeRate !== '' &&
        (!Number.isFinite(Number(enteredExchangeRate)) || Number(enteredExchangeRate) <= 0)) {
      this.errorMessage.set('Kurs manual harus berupa angka positif.');
      return;
    }
    const input: AccountingJournalRequest = {
      entryDate: this.journalDate(),
      description: this.journalDescription().trim(),
      currencyCode: this.journalCurrencyCode(),
      ...(this.journalCurrencyCode() !== (this.settings()?.functionalCurrency ?? 'IDR') && enteredExchangeRate
        ? { exchangeRate: Number(enteredExchangeRate) }
        : {}),
      lines: this.journalLines().map((line) => ({
        accountId: line.accountId,
        ...(line.description.trim() ? { description: line.description.trim() } : {}),
        debit: String(line.debit ?? 0),
        credit: String(line.credit ?? 0),
      })),
    };
    if (!input.description || input.lines.some((line) => !line.accountId)) {
      this.errorMessage.set('Isi keterangan jurnal dan pilih akun untuk setiap baris.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    const saveRequest = asDraft
      ? this.accounting.createJournalDraft(input).pipe(map(() => undefined))
      : this.accounting.createJournal(input).pipe(map(() => undefined));
    saveRequest.subscribe({
      next: () => {
        this.successMessage.set(asDraft ? 'Draft jurnal berhasil disimpan.' : 'Jurnal umum berhasil diposting.');
        this.journalDescription.set('');
        this.journalLines.set([emptyLine(), emptyLine()]);
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Jurnal gagal disimpan.'),
    });
  }

  protected readonly reversingJournalId = signal<string | null>(null);
  protected readonly reversalDraft = signal({ entryDate: '', reason: '' });

  protected canReverse(journal: AccountingJournal): boolean {
    return !!journal.reversible && !journal.reversedByJournalId;
  }
  protected startReversal(journal: AccountingJournal): void {
    const today = new Date().toISOString().slice(0, 10);
    this.reversalDraft.set({ entryDate: today < journal.entryDate ? journal.entryDate : today, reason: '' });
    this.reversingJournalId.set(journal.id);
    this.errorMessage.set('');
  }
  protected cancelReversal(): void { this.reversingJournalId.set(null); }
  protected updateReversalDraft(field: 'entryDate' | 'reason', value: string): void {
    this.reversalDraft.update((draft) => ({ ...draft, [field]: value }));
  }
  protected reverseJournal(journal: AccountingJournal): void {
    const draft = this.reversalDraft();
    if (!draft.entryDate || draft.entryDate < journal.entryDate) {
      this.errorMessage.set('Tanggal jurnal pembalik tidak boleh sebelum tanggal jurnal asal.');
      return;
    }
    if (draft.reason.trim().length < 5) {
      this.errorMessage.set('Isi alasan pembalikan minimal 5 karakter.');
      return;
    }
    this.saving.set(true);
    this.accounting.reverseJournal(journal.id, { entryDate: draft.entryDate, reason: draft.reason.trim() }).subscribe({
      next: () => {
        this.saving.set(false);
        this.reversingJournalId.set(null);
        this.successMessage.set(`Jurnal pembalik untuk "${journal.description}" diposting.`);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Jurnal pembalik gagal diposting.'),
    });
  }

  protected postJournalDraft(id: string): void {
    this.saving.set(true);
    this.accounting.postJournalDraft(id).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Draft jurnal berhasil diposting.');
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Draft jurnal gagal diposting.'),
    });
  }

  protected updateRecurringJournalDraft<K extends keyof ReturnType<typeof this.recurringJournalDraft>>(
    field: K,
    value: ReturnType<typeof this.recurringJournalDraft>[K],
  ): void {
    this.recurringJournalDraft.update((current) => ({ ...current, [field]: value }));
  }

  protected createRecurringJournal(): void {
    const draft = this.recurringJournalDraft();
    if (!draft.name.trim() || !draft.description.trim() || !draft.startDate ||
        draft.dayOfMonth < 1 || draft.dayOfMonth > 28 || !this.journalBalanced()) {
      this.errorMessage.set('Lengkapi template dengan tanggal dan jurnal yang seimbang.');
      return;
    }
    const lines = this.journalLines().map((line) => ({
      accountId: line.accountId,
      ...(line.description.trim() ? { description: line.description.trim() } : {}),
      debit: String(line.debit ?? 0),
      credit: String(line.credit ?? 0),
    }));
    if (lines.some((line) => !line.accountId)) {
      this.errorMessage.set('Pilih akun untuk setiap baris jurnal berulang.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.createRecurringJournal({
      name: draft.name.trim(),
      description: draft.description.trim(),
      startDate: draft.startDate,
      endDate: draft.endDate || null,
      dayOfMonth: draft.dayOfMonth,
      lines,
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Template jurnal bulanan berhasil dibuat.');
        this.recurringJournalDraft.update((current) => ({ ...current, name: '', description: '' }));
        this.journalLines.set([emptyLine(), emptyLine()]);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Template jurnal berulang tidak dapat disimpan.'),
    });
  }

  protected toggleRecurringJournal(template: AccountingRecurringJournal): void {
    this.saving.set(true);
    this.accounting.setRecurringJournalActive(template.id, !template.active).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(template.active ? 'Template jurnal dinonaktifkan.' : 'Template jurnal diaktifkan.');
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Status template jurnal gagal diperbarui.'),
    });
  }

  protected processDueRecurringJournals(): void {
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.processDueRecurringJournals(localDate()).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.successMessage.set(`${result.posted.length} jurnal diposting, ${result.skipped.length} dilewati, ${result.failures.length} gagal.`);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Jurnal jatuh tempo gagal diproses.'),
    });
  }

  protected createOpeningBalance(): void {
    if (!this.journalBalanced()) {
      this.errorMessage.set('Saldo awal harus memiliki minimal dua baris dengan debit dan kredit yang seimbang.');
      return;
    }
    const input: AccountingJournalRequest = {
      entryDate: this.openingDate(),
      description: this.journalDescription().trim() || 'Pencatatan saldo awal',
      lines: this.journalLines().map((line) => ({
        accountId: line.accountId,
        ...(line.description.trim() ? { description: line.description.trim() } : {}),
        debit: String(line.debit ?? 0),
        credit: String(line.credit ?? 0),
      })),
    };
    if (input.lines.some((line) => !line.accountId)) {
      this.errorMessage.set('Pilih akun untuk setiap baris saldo awal.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.createOpeningBalance(input).subscribe({
      next: () => {
        this.successMessage.set('Saldo awal berhasil diposting.');
        this.journalDescription.set('');
        this.journalLines.set([emptyLine(), emptyLine()]);
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Saldo awal gagal disimpan.'),
    });
  }

  protected updateCashDraft<K extends keyof ReturnType<typeof this.cashDraft>>(
    key: K,
    value: ReturnType<typeof this.cashDraft>[K],
  ): void {
    this.cashDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected createCashTransaction(): void {
    const draft = this.cashDraft();
    if (!draft.description.trim() || !draft.counterpartAccountId || Number(draft.amount) <= 0) {
      this.errorMessage.set('Lengkapi keterangan, akun lawan, dan jumlah transaksi kas/bank.');
      return;
    }

    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.createCashTransaction({
      ...draft,
      description: draft.description.trim(),
      amount: draft.amount,
    }).subscribe({
      next: () => {
        this.successMessage.set('Transaksi kas/bank berhasil diposting.');
        this.cashDraft.update((value) => ({ ...value, description: '', amount: '' }));
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Transaksi kas/bank gagal disimpan.'),
    });
  }

  protected updateBankStatementInput<K extends keyof ReturnType<typeof this.bankStatementInput>>(
    key: K,
    value: ReturnType<typeof this.bankStatementInput>[K],
  ): void {
    this.bankStatementInput.update((input) => ({ ...input, [key]: value }));
    this.bankReconciliationPreview.set(null);
  }

  protected async readBankStatement(event: Event): Promise<void> {
    const inputElement = event.target as HTMLInputElement;
    const file = inputElement.files?.[0];
    if (!file) return;
    this.bankStatementLines.set([]);
    this.bankReconciliationPreview.set(null);
    try {
      const table = await readSpreadsheetFile(file);
      if (table.rows.length > 1000) throw new Error('Statement maksimal berisi 1.000 baris mutasi.');
      const headers = table.headers.map((header) => header.trim().toLocaleLowerCase().replace(/[\s_-]+/g, ''));
      const findColumn = (...names: string[]) => headers.findIndex((header) => names.includes(header));
      const dateColumn = findColumn('date', 'tanggal', 'transactiondate', 'tgl');
      const descriptionColumn = findColumn('description', 'keterangan', 'deskripsi', 'detail');
      const directionColumn = findColumn('direction', 'arah', 'jenis', 'type');
      const amountColumn = findColumn('amount', 'jumlah', 'nominal');
      const referenceColumn = findColumn('reference', 'referensi', 'ref');
      if ([dateColumn, descriptionColumn, directionColumn, amountColumn].some((column) => column < 0)) {
        throw new Error('CSV harus memiliki kolom tanggal, keterangan, arah, dan jumlah.');
      }

      const lines = table.rows.map((row, index) => {
        const transactionDate = this.statementDateValue(row[dateColumn]);
        const description = String(row[descriptionColumn] ?? '').trim();
        const direction = this.statementDirection(row[directionColumn]);
        const amount = this.statementAmount(row[amountColumn]);
        if (!transactionDate || !description || !direction || !amount) {
          throw new Error(`Data mutasi pada baris ${index + 2} tidak valid.`);
        }
        const reference = referenceColumn >= 0 ? String(row[referenceColumn] ?? '').trim() : '';
        return { transactionDate, description, direction, amount, ...(reference ? { reference } : {}) };
      });
      this.bankStatementLines.set(lines);
      this.bankReconciliationPreview.set(null);
      this.errorMessage.set('');
      this.successMessage.set(`${lines.length} mutasi siap dicocokkan.`);
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Berkas statement tidak dapat dibaca.');
    } finally {
      inputElement.value = '';
    }
  }

  protected previewBankStatement(): void {
    const input = this.bankReconciliationInput();
    if (!input) return;
    this.saving.set(true);
    this.accounting.previewBankReconciliation(input).subscribe({
      next: (result) => {
        this.bankReconciliationPreview.set(result);
        this.successMessage.set(`${result.matchedCount} mutasi cocok; ${result.reviewCount} perlu ditinjau.`);
        this.saving.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Pencocokan mutasi bank gagal.'),
    });
  }

  protected saveBankStatement(): void {
    const input = this.bankReconciliationInput();
    if (!input || !this.bankReconciliationPreview()) return;
    this.saving.set(true);
    this.accounting.saveBankReconciliation(input).subscribe({
      next: () => {
        this.bankReconciliationPreview.set(null);
        this.bankStatementLines.set([]);
        this.successMessage.set('Riwayat rekonsiliasi mutasi bank tersimpan.');
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Rekonsiliasi mutasi bank gagal disimpan.'),
    });
  }

  protected toggleBankReconciliation(reconciliationId: string): void {
    if (this.expandedBankReconciliationId() === reconciliationId) {
      this.expandedBankReconciliationId.set('');
      this.bankReconciliationLines.set([]);
      return;
    }
    this.expandedBankReconciliationId.set(reconciliationId);
    this.loading.set(true);
    this.accounting.listBankReconciliationLines(reconciliationId).subscribe({
      next: (lines) => {
        this.bankReconciliationLines.set(lines);
        this.bankMatchChoices.set({});
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Rincian rekonsiliasi tidak dapat dimuat.'),
    });
  }

  protected chooseBankMatch(lineId: string, journalLineId: string): void {
    this.bankMatchChoices.update((choices) => ({ ...choices, [lineId]: journalLineId }));
  }

  protected matchBankLine(line: AccountingBankReconciliationReviewLine): void {
    const journalLineId = this.bankMatchChoices()[line.id];
    const reconciliationId = this.expandedBankReconciliationId();
    if (!journalLineId || !reconciliationId) {
      this.errorMessage.set('Pilih jurnal yang akan dicocokkan.');
      return;
    }
    this.saving.set(true);
    this.accounting.matchBankReconciliationLine(reconciliationId, line.id, journalLineId).subscribe({
      next: () => {
        this.successMessage.set('Mutasi berhasil dicocokkan dengan jurnal.');
        this.saving.set(false);
        this.accounting.listBankReconciliationLines(reconciliationId).subscribe({
          next: (lines) => this.bankReconciliationLines.set(lines),
          error: (error: unknown) => this.fail(error, 'Rincian rekonsiliasi tidak dapat dimuat.'),
        });
        this.accounting.listBankReconciliations().subscribe({
          next: (rows) => this.bankReconciliations.set(rows),
          error: (error: unknown) => this.fail(error, 'Riwayat rekonsiliasi tidak dapat dimuat.'),
        });
      },
      error: (error: unknown) => this.fail(error, 'Mutasi tidak dapat dicocokkan dengan jurnal tersebut.'),
    });
  }

  protected updateExpenseDraft<K extends keyof ReturnType<typeof this.expenseDraft>>(
    key: K,
    value: ReturnType<typeof this.expenseDraft>[K],
  ): void {
    this.expenseDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected createExpense(): void {
    const draft = this.expenseDraft();
    if (!draft.description.trim() || Number(draft.amount) <= 0) {
      this.errorMessage.set('Lengkapi keterangan dan jumlah beban.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.createExpense({
      ...draft,
      description: draft.description.trim(),
      amount: draft.amount,
      ...(draft.accountId ? { accountId: draft.accountId } : {}),
    }).subscribe({
      next: () => {
        this.successMessage.set('Beban operasional berhasil diposting.');
        this.expenseDraft.update((value) => ({ ...value, description: '', amount: '' }));
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Beban operasional gagal disimpan.'),
    });
  }

  protected updateReceivableDraft<K extends keyof ReturnType<typeof this.receivableDraft>>(
    key: K,
    value: ReturnType<typeof this.receivableDraft>[K],
  ): void {
    this.receivableDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected createReceivable(): void {
    const draft = this.receivableDraft();
    if (!draft.customerId || !draft.reference.trim() || !draft.description.trim() || Number(draft.total) <= 0) {
      this.errorMessage.set('Lengkapi pelanggan, nomor referensi, keterangan, dan nilai tagihan.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.createReceivable({
      ...draft,
      reference: draft.reference.trim(),
      description: draft.description.trim(),
      dueDate: draft.dueDate || null,
    }).subscribe({
      next: () => {
        this.successMessage.set('Tagihan piutang berhasil dibuat dan dijurnal.');
        this.receivableDraft.update((value) => ({
          ...value, reference: '', description: '', total: '', taxAmount: '0',
        }));
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Tagihan piutang gagal dibuat.'),
    });
  }

  protected importAccounts(rows: SpreadsheetRecord[]): void {
    this.runAccountingImport(rows, (row) => {
      const type = String(row['type'] ?? '').trim();
      const normalBalance = String(row['normalBalance'] ?? '').trim();
      if (!isAccountingAccountType(type)) throw new Error('Jenis akun harus asset, liability, equity, revenue, atau expense.');
      if (normalBalance !== 'debit' && normalBalance !== 'credit') {
        throw new Error('Saldo normal harus debit atau credit.');
      }
      return this.accounting.createAccount({
        code: String(row['code'] ?? '').trim(),
        name: String(row['name'] ?? '').trim(),
        type,
        normalBalance,
      });
    }, 'akun');
  }

  protected importJournalLines(rows: SpreadsheetRecord[]): void {
    if (!rows.length) return;
    const headerKey = (row: SpreadsheetRecord): string =>
      `${String(row['entryDate'] ?? '')}|${String(row['description'] ?? '').trim()}`;
    if (rows.some((row) => headerKey(row) !== headerKey(rows[0]))) {
      this.errorMessage.set('Satu file jurnal hanya dapat berisi satu tanggal dan keterangan jurnal.');
      return;
    }

    try {
      const lines = rows.map((row) => {
        const code = String(row['accountCode'] ?? '').trim();
        const account = this.accounts().find((item) =>
          item.active && item.code.toLocaleLowerCase() === code.toLocaleLowerCase(),
        );
        if (!account) throw new Error(`Akun dengan kode ${code} tidak ditemukan atau tidak aktif.`);
        const debit = Number(row['debit'] ?? 0);
        const credit = Number(row['credit'] ?? 0);
        if (!Number.isFinite(debit) || !Number.isFinite(credit) || debit < 0 || credit < 0 ||
          ((debit > 0) === (credit > 0))) {
          throw new Error(`Baris akun ${code} harus mengisi tepat satu nilai debit atau kredit.`);
        }
        return {
          accountId: account.id,
          description: String(row['lineDescription'] ?? '').trim(),
          debit,
          credit,
        };
      });
      const debitTotal = lines.reduce((sum, line) => sum + Math.round((line.debit ?? 0) * 100), 0);
      const creditTotal = lines.reduce((sum, line) => sum + Math.round((line.credit ?? 0) * 100), 0);
      if (lines.length < 2 || debitTotal <= 0 || debitTotal !== creditTotal) {
        throw new Error('Jurnal impor harus memiliki minimal dua baris dengan total debit dan kredit yang seimbang.');
      }

      const header = rows[0];
      this.journalLines.set(lines);
      this.journalDescription.set(String(header['description'] ?? '').trim());
      if (this.section() === 'opening-balances') this.openingDate.set(String(header['entryDate']));
      else this.journalDate.set(String(header['entryDate']));
      this.errorMessage.set('');
      this.successMessage.set(`${lines.length} baris jurnal dimuat ke formulir. Periksa kembali lalu posting untuk menyimpan.`);
    } catch (error: unknown) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Baris jurnal tidak valid.');
    }
  }

  protected importCashTransactions(rows: SpreadsheetRecord[]): void {
    this.runAccountingImport(rows, (row) => {
      const direction = String(row['direction'] ?? '').trim();
      const paymentMethod = String(row['paymentMethod'] ?? '').trim();
      const counterpartAccountCode = String(row['counterpartAccountCode'] ?? '').trim();
      const account = this.accounts().find((item) =>
        item.active && item.code.toLocaleLowerCase() === counterpartAccountCode.toLocaleLowerCase(),
      );
      if (direction !== 'receipt' && direction !== 'payment') {
        throw new Error('Jenis transaksi harus receipt atau payment.');
      }
      if (!isAccountingPaymentMethod(paymentMethod)) {
        throw new Error('Metode pembayaran harus cash, bank_transfer, card, qris, atau edc.');
      }
      if (!account) throw new Error(`Akun lawan ${counterpartAccountCode} tidak ditemukan atau tidak aktif.`);
      const amount = positiveAmount(row['amount'], 'Jumlah transaksi');
      return this.accounting.createCashTransaction({
        entryDate: String(row['entryDate']),
        direction,
        description: String(row['description'] ?? '').trim(),
        counterpartAccountId: account.id,
        amount: String(amount),
        paymentMethod,
      });
    }, 'transaksi kas/bank');
  }

  protected importExpenses(rows: SpreadsheetRecord[]): void {
    this.runAccountingImport(rows, (row) => {
      const accountCode = optionalAccountingText(row['accountCode']);
      const account = accountCode
        ? this.accounts().find((item) =>
          item.active && item.code.toLocaleLowerCase() === accountCode.toLocaleLowerCase(),
        )
        : undefined;
      if (accountCode && !account) throw new Error(`Akun beban ${accountCode} tidak ditemukan atau tidak aktif.`);
      const paymentMethod = String(row['paymentMethod'] ?? '').trim();
      if (!isAccountingPaymentMethod(paymentMethod)) {
        throw new Error('Metode pembayaran harus cash, bank_transfer, card, qris, atau edc.');
      }
      return this.accounting.createExpense({
        entryDate: String(row['entryDate']),
        description: String(row['description'] ?? '').trim(),
        ...(account ? { accountId: account.id } : {}),
        amount: String(positiveAmount(row['amount'], 'Jumlah beban')),
        paymentMethod,
      });
    }, 'beban operasional');
  }

  protected importReceivables(rows: SpreadsheetRecord[]): void {
    this.runAccountingImport(rows, (row) => {
      const customerName = String(row['customerName'] ?? '').trim();
      const customer = this.parties().find((party) =>
        party.name.toLocaleLowerCase() === customerName.toLocaleLowerCase(),
      );
      if (!customer) throw new Error(`Pelanggan "${customerName}" tidak ditemukan.`);
      const total = positiveAmount(row['total'], 'Total tagihan');
      const taxAmount = Number(row['taxAmount'] ?? 0);
      if (!Number.isFinite(taxAmount) || taxAmount < 0 || taxAmount > total) {
        throw new Error('Pajak harus bernilai nol atau lebih dan tidak melebihi total tagihan.');
      }
      return this.accounting.createReceivable({
        customerId: customer.id,
        reference: String(row['reference'] ?? '').trim(),
        description: String(row['description'] ?? '').trim(),
        issueDate: String(row['issueDate']),
        dueDate: optionalAccountingText(row['dueDate']),
        total: String(total),
        taxAmount: String(taxAmount),
      });
    }, 'tagihan piutang');
  }

  protected selectOpenItem(item: AccountingOpenItem): void {
    this.selectedOpenItemId.set(item.id);
    this.paymentDraft.update((draft) => ({ ...draft, amount: String(item.outstandingAmount) }));
  }

  protected updatePaymentDraft<K extends keyof ReturnType<typeof this.paymentDraft>>(
    key: K,
    value: ReturnType<typeof this.paymentDraft>[K],
  ): void {
    this.paymentDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateFollowUpDraft<K extends keyof ReturnType<typeof this.followUpDraft>>(
    key: K,
    value: ReturnType<typeof this.followUpDraft>[K],
  ): void {
    this.followUpDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected recordReceivableFollowUp(): void {
    const item = this.selectedOpenItem();
    const draft = this.followUpDraft();
    if (!item || item.kind !== 'receivable' || !draft.note.trim()) {
      this.errorMessage.set('Pilih tagihan piutang dan isi catatan tindak lanjut.');
      return;
    }
    let nextFollowUpAt: string | null = null;
    if (draft.nextFollowUpAt) {
      const parsedDate = new Date(draft.nextFollowUpAt);
      if (Number.isNaN(parsedDate.getTime())) {
        this.errorMessage.set('Tanggal pengingat berikutnya tidak valid.');
        return;
      }
      nextFollowUpAt = parsedDate.toISOString();
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.recordReceivableFollowUp(item.id, {
      contactMethod: draft.contactMethod,
      note: draft.note.trim(),
      nextFollowUpAt,
    }).subscribe({
      next: () => {
        this.successMessage.set('Tindak lanjut piutang berhasil dicatat.');
        this.followUpDraft.update((value) => ({ ...value, note: '', nextFollowUpAt: '' }));
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Tindak lanjut piutang gagal dicatat.'),
    });
  }

  protected settleOpenItem(): void {
    const itemId = this.selectedOpenItemId();
    const draft = this.paymentDraft();
    if (!itemId || Number(draft.amount) <= 0) {
      this.errorMessage.set('Pilih tagihan dan masukkan jumlah pembayaran yang valid.');
      return;
    }
    const withhold = draft.withhold && this.section() === 'payables';
    if (withhold && draft.pph23Base && Number(draft.pph23Base) > Number(draft.amount)) {
      this.errorMessage.set('DPP PPh 23 tidak boleh melebihi jumlah pembayaran (DPP tidak termasuk PPN).');
      return;
    }
    if (withhold && draft.pph23ObjectCode.trim() && !/^\d{2}-\d{3}-\d{2}$/.test(draft.pph23ObjectCode.trim())) {
      this.errorMessage.set('Kode objek pajak harus berformat 00-000-00, misalnya 24-104-01.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.settleOpenItem(itemId, {
      paidAt: draft.paidAt,
      amount: draft.amount,
      paymentMethod: draft.paymentMethod,
      ...(withhold ? { withholding: {
        category: draft.pph23Category,
        ...(draft.pph23Base ? { baseAmount: String(draft.pph23Base) } : {}),
        objectCode: draft.pph23ObjectCode.trim() || null,
      } } : {}),
    }).subscribe({
      next: (result) => {
        const withheld = result.withholding;
        this.successMessage.set(withheld
          ? `Pembayaran dicatat. PPh 23 ${withheld.rate}% dipotong ${formatMoney(withheld.amount)}; ditransfer ke pemasok ${formatMoney(withheld.netPaid)}.${withheld.withoutTaxId ? ' Pemasok belum punya NPWP/NIK, sehingga tarif dinaikkan 100%.' : ''}`
          : 'Pembayaran berhasil dicatat dan dijurnal.');
        this.selectedOpenItemId.set('');
        this.paymentDraft.update((value) => ({ ...value, amount: '', withhold: false, pph23Base: '', pph23ObjectCode: '' }));
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Pembayaran gagal dicatat.'),
    });
  }

  protected updateAssetDraft<K extends keyof ReturnType<typeof this.assetDraft>>(
    key: K,
    value: ReturnType<typeof this.assetDraft>[K],
  ): void {
    this.assetDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected selectAsset(equipmentId: string): void {
    const asset = this.assets().find((item) => item.id === equipmentId);
    this.assetDraft.update((draft) => ({
      ...draft,
      equipmentId,
      entryDate: asset?.purchaseDate ?? draft.entryDate,
      startDate: asset?.purchaseDate ?? draft.startDate,
    }));
  }

  protected capitalizeAsset(): void {
    const draft = this.assetDraft();
    if (!draft.equipmentId || !draft.entryDate) {
      this.errorMessage.set('Pilih aset dan tanggal perolehan.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.capitalizeAsset(draft.equipmentId, {
      entryDate: draft.entryDate,
      paymentMethod: draft.paymentMethod,
    }).subscribe({
      next: () => {
        this.successMessage.set('Perolehan aset berhasil dicatat ke jurnal.');
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Perolehan aset gagal dicatat.'),
    });
  }

  protected configureAsset(): void {
    const draft = this.assetDraft();
    if (!draft.equipmentId || !draft.startDate || draft.usefulLifeMonths < 1 || Number(draft.residualValue) < 0) {
      this.errorMessage.set('Pilih aset dan lengkapi nilai residu, umur manfaat, serta tanggal mulai.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.configureAsset(draft.equipmentId, {
      residualValue: draft.residualValue,
      usefulLifeMonths: draft.usefulLifeMonths,
      startDate: draft.startDate,
    }).subscribe({
      next: () => {
        this.successMessage.set('Jadwal penyusutan berhasil disimpan.');
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Jadwal penyusutan gagal disimpan.'),
    });
  }

  protected postDepreciation(): void {
    const draft = this.assetDraft();
    if (!draft.equipmentId || !draft.periodMonth) {
      this.errorMessage.set('Pilih aset dan periode penyusutan.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.postAssetDepreciation(draft.equipmentId, {
      periodDate: `${draft.periodMonth}-01`,
    }).subscribe({
      next: () => {
        this.successMessage.set('Penyusutan berhasil diposting ke jurnal.');
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Penyusutan gagal diposting.'),
    });
  }

  protected updateMapping<K extends AccountingMappingKey>(key: K, code: string): void {
    this.settings.update((settings) => settings ? { ...settings, [key]: code } : settings);
  }

  private bankReconciliationInput() {
    const draft = this.bankStatementInput();
    const lines = this.bankStatementLines();
    if (!draft.accountId || !draft.statementReference.trim() || !draft.statementDate || !lines.length) {
      this.errorMessage.set('Pilih akun bank, isi referensi dan tanggal statement, lalu muat CSV yang valid.');
      return null;
    }
    this.errorMessage.set('');
    return {
      ...draft,
      statementReference: draft.statementReference.trim(),
      lines,
    };
  }

  private statementDateValue(value: unknown): string | null {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return localDate(new Date(value));
    const text = String(value ?? '').trim();
    const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    const slashDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
    const normalized = isoDate
      ? text
      : slashDate
        ? `${slashDate[3]}-${slashDate[2].padStart(2, '0')}-${slashDate[1].padStart(2, '0')}`
        : '';
    if (!normalized) return null;
    const parsed = new Date(`${normalized}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === normalized ? normalized : null;
  }

  private statementDirection(value: unknown): AccountingBankStatementLine['direction'] | null {
    const direction = String(value ?? '').trim().toLocaleLowerCase();
    if (['in', 'credit', 'cr', 'masuk', 'kredit', 'deposit'].includes(direction)) return 'in';
    if (['out', 'debit', 'dr', 'keluar', 'withdrawal'].includes(direction)) return 'out';
    return null;
  }

  private statementAmount(value: unknown): string | null {
    if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value.toFixed(2) : null;
    let text = String(value ?? '').trim().replace(/[^\d.,+-]/g, '');
    if (!text || /[+-]/.test(text)) return null;
    const comma = text.lastIndexOf(',');
    const dot = text.lastIndexOf('.');
    if (comma >= 0 && dot >= 0) {
      const decimalSeparator = comma > dot ? ',' : '.';
      const thousandsSeparator = decimalSeparator === ',' ? /\./g : /,/g;
      text = text.replace(thousandsSeparator, '').replace(decimalSeparator, '.');
    } else if (comma >= 0) {
      const decimals = text.length - comma - 1;
      text = decimals > 0 && decimals <= 2 ? text.replace(',', '.') : text.replace(/,/g, '');
    } else if (dot >= 0 && text.length - dot - 1 === 3) {
      text = text.replace(/\./g, '');
    }
    const parsed = Number(text);
    return Number.isFinite(parsed) && parsed > 0 ? parsed.toFixed(2) : null;
  }

  protected updatePaymentMethod(key: AccountingPaymentMethod, code: string): void {
    this.settings.update((settings) => settings
      ? { ...settings, paymentMethods: { ...settings.paymentMethods, [key]: code } }
      : settings);
  }

  protected updateTaxRate(value: string): void {
    this.settings.update((settings) => settings ? { ...settings, taxRate: value } : settings);
  }

  protected accountsForMapping(key: AccountingMappingKey | 'paymentMethods'): AccountingAccount[] {
    const types: Record<AccountingMappingKey | 'paymentMethods', AccountingAccountType> = {
      salesRevenue: 'revenue',
      inventory: 'asset',
      cogs: 'expense',
      taxPayable: 'liability',
      receivables: 'asset',
      payables: 'liability',
      operatingExpense: 'expense',
      inventoryLossExpense: 'expense',
      fixedAssets: 'asset',
      depreciationExpense: 'expense',
      accumulatedDepreciation: 'asset',
      retainedEarnings: 'equity',
      customerStoreCreditLiability: 'liability',
      pph23Payable: 'liability',
      paymentMethods: 'asset',
    };
    return this.accounts().filter((account) => account.active && account.type === types[key]);
  }

  protected saveSettings(): void {
    const settings = this.settings();
    if (!settings) return;
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.updateSettings(settings).subscribe({
      next: (result) => { this.settings.set(result); this.successMessage.set('Pemetaan akun berhasil disimpan.'); this.saving.set(false); },
      error: (error: unknown) => this.fail(error, 'Pengaturan akuntansi gagal disimpan.'),
    });
  }

  protected closePeriod(): void {
    const startDate = this.closeStartDate();
    const endDate = this.closeEndDate();
    if (startDate > endDate) {
      this.errorMessage.set('Tanggal awal periode tidak boleh melewati tanggal akhir.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.closePeriod({ startDate, endDate }).subscribe({
      next: () => {
        this.successMessage.set('Periode berhasil ditutup. Jurnal baru pada rentang tanggal ini akan ditolak.');
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Periode gagal ditutup.'),
    });
  }

  protected updateCloseChecklistNote(taskId: string, value: string): void {
    this.closeChecklistNotes.update((notes) => ({ ...notes, [taskId]: value }));
  }

  protected approvedCloseTaskCount(): number {
    return this.closeChecklist()?.tasks.filter((task) => task.status === 'approved').length ?? 0;
  }

  protected loadCloseChecklist(): void {
    const range = this.closeChecklistRange();
    if (!range) return;
    this.loading.set(true);
    this.accounting.getCloseChecklist(range).subscribe({
      next: (checklist) => {
        this.setCloseChecklist(checklist);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Checklist tutup buku gagal dimuat.'),
    });
  }

  protected createCloseChecklist(): void {
    const range = this.closeChecklistRange();
    if (!range) return;
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.createCloseChecklist(range).subscribe({
      next: (checklist) => {
        this.setCloseChecklist(checklist);
        this.successMessage.set('Checklist tutup buku berhasil disiapkan.');
        this.saving.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Checklist tutup buku gagal dibuat.'),
    });
  }

  protected completeCloseChecklistTask(task: AccountingCloseChecklistTask): void {
    const checklist = this.closeChecklist();
    if (!checklist) return;
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.completeCloseChecklistTask(
      checklist.id,
      task.id,
      this.closeChecklistNotes()[task.id] ?? '',
    ).subscribe({
      next: (updated) => {
        this.setCloseChecklist(updated);
        this.successMessage.set(`Tugas "${task.title}" ditandai selesai dan menunggu peninjauan.`);
        this.saving.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Tugas checklist gagal diselesaikan.'),
    });
  }

  protected reviewCloseChecklistTask(
    task: AccountingCloseChecklistTask,
    decision: 'approve' | 'reject',
  ): void {
    const checklist = this.closeChecklist();
    if (!checklist) return;
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.reviewCloseChecklistTask(checklist.id, task.id, {
      decision,
      note: this.closeChecklistNotes()[task.id] ?? '',
    }).subscribe({
      next: (updated) => {
        this.setCloseChecklist(updated);
        this.successMessage.set(decision === 'approve'
          ? `Tugas "${task.title}" disetujui.`
          : `Tugas "${task.title}" ditolak dan dikembalikan untuk diperbaiki.`);
        this.saving.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Peninjauan tugas checklist gagal disimpan.'),
    });
  }

  private closeChecklistRange(): { startDate: string; endDate: string } | null {
    const startDate = this.closeStartDate();
    const endDate = this.closeEndDate();
    if (startDate > endDate) {
      this.errorMessage.set('Tanggal awal periode tidak boleh melewati tanggal akhir.');
      return null;
    }
    this.errorMessage.set('');
    return { startDate, endDate };
  }

  private setCloseChecklist(checklist: AccountingCloseChecklist | null): void {
    this.closeChecklist.set(checklist);
    this.closeChecklistNotes.set(Object.fromEntries(
      (checklist?.tasks ?? []).map((task) => [
        task.id,
        task.status === 'completed' ? task.reviewNote ?? '' : task.completionNote ?? '',
      ]),
    ));
  }

  protected reopenPeriod(period: AccountingPeriod): void {
    const reason = this.reopenReason().trim();
    if (!reason) {
      this.errorMessage.set('Tuliskan alasan sebelum membuka kembali periode.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.reopenPeriod(period.id, reason).subscribe({
      next: () => {
        this.successMessage.set('Periode dibuka kembali dan alasannya tercatat di audit.');
        this.reopenReason.set('');
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Periode tidak dapat dibuka kembali.'),
    });
  }

  protected loadCashFlowForecast(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.accounting.getCashFlowForecast({
      asOf: this.forecastAsOf(),
      horizonDays: this.forecastHorizonDays(),
    }).subscribe({
      next: (result) => {
        this.cashFlowForecast.set(result);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Prakiraan arus kas gagal dimuat.'),
    });
  }

  protected simulateFinancialScenario(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.financialScenario.set(null);
    this.accounting.simulateFinancialScenario({
      asOf: this.forecastAsOf(),
      horizonDays: this.forecastHorizonDays(),
      ...this.scenarioDraft(),
    }).subscribe({
      next: (result) => {
        this.financialScenario.set(result);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Simulasi skenario keuangan gagal dihitung.'),
    });
  }

  protected updateScenarioDraft(
    field: 'salesChangePercent' | 'priceChangePercent' | 'expenseChangePercent',
    value: number,
  ): void {
    this.scenarioDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected displayCell(row: Record<string, unknown>, column: string): string {
    const value = row[column];
    if (value === null || value === undefined || value === '') return '—';
    if (/debit|credit|balance|value|revenue|expense|profit|inflow|outflow|cash|bank|payable|receivable|assets|liabilities|equity|netincome/i.test(column)) {
      const amount = Number(value);
      if (Number.isFinite(amount)) return this.formatMoney(amount);
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }

  private loadAccounts(): void {
    this.loading.set(true);
    this.accounting.getAccounts().subscribe({
      next: (result) => { this.accounts.set(result); this.loading.set(false); },
      error: (error: unknown) => this.fail(error, 'Daftar akun gagal dimuat.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loading.set(false);
    this.saving.set(false);
  }

  private reportTitle(section: string): string {
    const titles: Record<string, string> = {
      'cash-bank': 'Kas & Bank',
      sales: 'Jurnal Penjualan',
      purchases: 'Jurnal Pembelian',
      inventory: 'Persediaan & HPP',
      receivables: 'Piutang Usaha',
      payables: 'Utang Usaha',
      expenses: 'Beban Operasional',
      assets: 'Aset Tetap',
      tax: 'Pajak',
      reports: 'Laporan Keuangan',
      'income-statement': 'Laporan Laba Rugi',
      'profit-loss': 'Laporan Laba Rugi',
      'balance-sheet': 'Neraca',
      'cash-flow': 'Arus Kas',
      'general-ledger': 'Buku Besar',
      'trial-balance': 'Neraca Saldo',
    };
    return titles[section] ?? 'Laporan Akuntansi';
  }

  private runAccountingImport(
    rows: SpreadsheetRecord[],
    create: (row: SpreadsheetRecord) => Observable<unknown>,
    label: string,
  ): void {
    this.importing.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    importSpreadsheetRows(rows, create).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.loadSection();
        if (result.failed) {
          const details = result.failures.length ? ` ${result.failures.join(' ')}` : '';
          this.errorMessage.set(`${result.created} ${label} berhasil, ${result.failed} gagal.${details}`);
        } else {
          this.successMessage.set(`${result.created} ${label} berhasil diimpor.`);
        }
      },
      error: (error: unknown) => {
        this.importing.set(false);
        this.fail(error, `Impor ${label} gagal.`);
      },
    });
  }
}

function isAccountingAccountType(value: string): value is AccountingAccountType {
  return ['asset', 'liability', 'equity', 'revenue', 'expense'].includes(value);
}

type AccountingPaymentMethod = 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';

function isAccountingPaymentMethod(value: string): value is AccountingPaymentMethod {
  return ['cash', 'bank_transfer', 'card', 'qris', 'edc'].includes(value);
}

function optionalAccountingText(value: unknown): string | null {
  const text = String(value ?? '').trim();
  return text || null;
}

function positiveAmount(value: unknown, label: string): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error(`${label} harus lebih besar dari nol.`);
  return amount;
}
