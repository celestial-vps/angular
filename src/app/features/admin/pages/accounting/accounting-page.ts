import { DatePipe, UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ACCOUNTING_REPOSITORY } from '../../application/accounting-repository.token';
import {
  AccountingAccount,
  AccountingAccountType,
  AccountingAsset,
  AccountingDashboard,
  AccountingJournal,
  AccountingJournalRequest,
  AccountingOpenItem,
  AccountingOpenItemKind,
  AccountingPeriod,
  AccountingReport,
  AccountingReportType,
  AccountingParty,
  AccountingSettings
} from '../../domain/models/accounting.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

type AccountingMappingKey = Exclude<keyof AccountingSettings, 'paymentMethods' | 'taxRate'>;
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
  settings: { title: 'Pengaturan Akuntansi', description: 'Petakan akun untuk penjualan, persediaan, pajak, dan metode pembayaran.' },
};

const emptyLine = (): JournalLineDraft => ({ accountId: '', description: '', debit: null, credit: null });
const today = new Date();
const firstOfMonth = localDate(new Date(today.getFullYear(), today.getMonth(), 1));

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton, UiFormField, UpperCasePipe],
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
  protected readonly report = signal<AccountingReport | null>(null);
  protected readonly settings = signal<AccountingSettings | null>(null);
  protected readonly periods = signal<AccountingPeriod[]>([]);
  protected readonly parties = signal<AccountingParty[]>([]);
  protected readonly openItems = signal<AccountingOpenItem[]>([]);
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
  protected readonly journalLines = signal<JournalLineDraft[]>([emptyLine(), emptyLine()]);
  protected readonly closeStartDate = signal(firstOfMonth);
  protected readonly closeEndDate = signal(localDate());
  protected readonly openingDate = signal(localDate());
  protected readonly cashDraft = signal({
    entryDate: localDate(), description: '', direction: 'receipt' as 'receipt' | 'payment',
    counterpartAccountId: '', amount: '', paymentMethod: 'cash' as 'cash' | 'bank_transfer' | 'card',
  });
  protected readonly expenseDraft = signal({
    entryDate: localDate(), description: '', accountId: '',
    amount: '', paymentMethod: 'cash' as 'cash' | 'bank_transfer' | 'card',
  });
  protected readonly receivableDraft = signal({
    customerId: '', reference: '', description: '', issueDate: localDate(),
    dueDate: '', total: '', taxAmount: '0',
  });
  protected readonly selectedOpenItemId = signal('');
  protected readonly paymentDraft = signal({
    paidAt: localDate(), amount: '', paymentMethod: 'cash' as 'cash' | 'bank_transfer' | 'card',
  });
  protected readonly assetDraft = signal({
    equipmentId: '', residualValue: '0', usefulLifeMonths: 36,
    entryDate: localDate(), paymentMethod: 'cash' as 'cash' | 'bank_transfer' | 'card',
    startDate: localDate(), periodMonth: firstOfMonth.slice(0, 7),
  });
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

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
      }).subscribe({
        next: (result) => {
          this.accounts.set(result.accounts);
          this.journals.set(result.journals);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Jurnal akuntansi gagal dimuat.'),
      });
    } else if (section === 'settings') {
      this.loading.set(true);
      forkJoin({
        accounts: this.accounting.getAccounts(),
        settings: this.accounting.getSettings(),
      }).subscribe({
        next: (result) => {
          this.accounts.set(result.accounts);
          this.settings.set(result.settings);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Pengaturan akuntansi gagal dimuat.'),
      });
    } else if (section === 'close') {
      this.loading.set(true);
      this.accounting.getPeriods().subscribe({
        next: (result) => { this.periods.set(result); this.loading.set(false); },
        error: (error: unknown) => this.fail(error, 'Periode akuntansi gagal dimuat.'),
      });
    } else if (section === 'cash-bank' || section === 'expenses') {
      this.loading.set(true);
      forkJoin({
        accounts: this.accounting.getAccounts(),
        journals: this.accounting.getJournals(this.fromDate(), this.toDate()),
      }).subscribe({
        next: (result) => {
          this.accounts.set(result.accounts);
          this.journals.set(result.journals);
          this.loading.set(false);
        },
        error: (error: unknown) => this.fail(error, 'Transaksi kas dan jurnal gagal dimuat.'),
      });
    } else if (section === 'receivables' || section === 'payables') {
      const kind: AccountingOpenItemKind = section === 'receivables' ? 'receivable' : 'payable';
      const partyKind = kind === 'receivable' ? 'customer' : 'vendor';
      this.loading.set(true);
      forkJoin({
        parties: this.accounting.getParties(partyKind),
        items: this.accounting.getOpenItems(kind),
      }).subscribe({
        next: (result) => {
          this.parties.set(result.parties);
          this.openItems.set(result.items);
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

  protected addJournalLine(): void {
    this.journalLines.update((lines) => [...lines, emptyLine()]);
  }

  protected removeJournalLine(index: number): void {
    this.journalLines.update((lines) => lines.filter((_line, current) => current !== index));
  }

  protected createJournal(): void {
    if (!this.journalBalanced()) {
      this.errorMessage.set('Jurnal harus memiliki minimal dua baris dengan total debit dan kredit yang seimbang.');
      return;
    }
    const input: AccountingJournalRequest = {
      entryDate: this.journalDate(),
      description: this.journalDescription().trim(),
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
    this.accounting.createJournal(input).subscribe({
      next: () => {
        this.successMessage.set('Jurnal umum berhasil diposting.');
        this.journalDescription.set('');
        this.journalLines.set([emptyLine(), emptyLine()]);
        this.saving.set(false);
        this.loadSection();
      },
      error: (error: unknown) => this.fail(error, 'Jurnal gagal disimpan.'),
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

  protected settleOpenItem(): void {
    const itemId = this.selectedOpenItemId();
    const draft = this.paymentDraft();
    if (!itemId || Number(draft.amount) <= 0) {
      this.errorMessage.set('Pilih tagihan dan masukkan jumlah pembayaran yang valid.');
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    this.accounting.settleOpenItem(itemId, draft).subscribe({
      next: () => {
        this.successMessage.set('Pembayaran berhasil dicatat dan dijurnal.');
        this.selectedOpenItemId.set('');
        this.paymentDraft.update((value) => ({ ...value, amount: '' }));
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

  protected updatePaymentMethod(key: 'cash' | 'bank_transfer' | 'card', code: string): void {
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
}
