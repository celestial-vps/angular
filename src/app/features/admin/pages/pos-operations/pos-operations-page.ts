import { DatePipe, KeyValuePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { PosOperationsApiService, SaleHandoffRecord, SaleHandoffTarget, SaleInternalNote } from '../../../../core/data-access/pos-operations-api.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { CustomerApiService } from '../../../../core/data-access/customer-api.service';
import { BranchApiService } from '../../../../core/data-access/branch-api.service';
import {
  CashierShift,
  ApiErrorLogEntry,
  LoyaltyReward,
  LoyaltyRewardRedemption,
  DatabaseBackupStatus,
  DatabaseRestoreTestResult,
  OperationsMonitoringStatus,
  OfflineSubmission,
  PaymentDispute,
  PaymentDisputeStatus,
  PaymentSettlementImport,
  PosTransactionAnomaly,
  PosAnalytics,
  PosProfitabilityAnalytics,
  PosBusinessPolicy,
  PosGiftCard,
  PosPriceRule,
  PosPriceSimulation,
  PosPromotion,
  SaleVoidRequest,
  ServiceReadiness,
  PosRegister,
} from '../../../../shared/models/pos-operations.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { Product } from '../../../../shared/models/product.models';
import { InventoryWarehouse } from '../../domain/models/inventory.models';
import { Customer } from '../../domain/models/customer.models';
import { StoreBranch } from '../../../../shared/models/branch.models';

type PosSection = 'analytics' | 'promotions' | 'gift-cards' | 'settlements' | 'shifts' | 'offline' | 'policies' | 'readiness' | 'pricing' | 'risk-review' | 'loyalty-rewards' | 'registers' | 'handoffs';
const today = (): string => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date());
const daysAgo = (days: number): string => {
  const date = new Date(`${today()}T00:00:00+07:00`);
  date.setDate(date.getDate() - days);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(date);
};
const daysAhead = (days: number): string => {
  const date = new Date(`${today()}T00:00:00+07:00`);
  date.setDate(date.getDate() + days);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(date);
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, KeyValuePipe, TitleCasePipe, FormsModule, UiAdminShell, UiButton],
  selector: 'app-pos-operations-page',
  templateUrl: './pos-operations-page.html',
  styleUrl: './pos-operations-page.scss',
})
export class PosOperationsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PosOperationsApiService);
  private readonly productsApi = inject(PosApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly customersApi = inject(CustomerApiService);
  private readonly branchesApi = inject(BranchApiService);
  private initialized = false;
  private productsLoaded = false;
  private warehousesLoaded = false;
  private customersLoaded = false;

  protected readonly section = signal<PosSection>('analytics');
  protected readonly title = signal('Analitik Operasional POS');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly from = signal(daysAgo(30));
  protected readonly to = signal(today());
  protected readonly analytics = signal<PosAnalytics | null>(null);
  protected readonly profitability = signal<PosProfitabilityAnalytics | null>(null);
  protected readonly businessPolicy = signal<PosBusinessPolicy | null>(null);
  protected readonly readiness = signal<ServiceReadiness | null>(null);
  protected readonly recentErrors = signal<ApiErrorLogEntry[]>([]);
  protected readonly recentErrorsLoading = signal(false);
  protected readonly recentErrorsError = signal('');
  protected readonly backupStatus = signal<DatabaseBackupStatus | null>(null);
  protected readonly backupActionLoading = signal(false);
  protected readonly auditExportLoading = signal(false);
  protected readonly auditExportFrom = signal(daysAgo(30));
  protected readonly auditExportTo = signal(today());
  protected readonly restoreTestResult = signal<DatabaseRestoreTestResult | null>(null);
  protected readonly operationsMonitoring = signal<OperationsMonitoringStatus | null>(null);
  protected readonly alertTestLoading = signal(false);
  protected readonly priceRules = signal<PosPriceRule[]>([]);
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly customers = signal<Customer[]>([]);
  protected readonly shifts = signal<CashierShift[]>([]);
  protected readonly promotions = signal<PosPromotion[]>([]);
  protected readonly giftCards = signal<PosGiftCard[]>([]);
  protected readonly loyaltyRewards = signal<LoyaltyReward[]>([]);
  protected readonly loyaltyRedemptions = signal<LoyaltyRewardRedemption[]>([]);
  protected readonly giftCardHistory = signal<PosGiftCard | null>(null);
  protected readonly issuedGiftCardCode = signal('');
  protected readonly products = signal<Product[]>([]);
  protected readonly submissions = signal<OfflineSubmission[]>([]);
  protected readonly imports = signal<PaymentSettlementImport[]>([]);
  protected readonly paymentDisputes = signal<PaymentDispute[]>([]);
  protected readonly saleVoidRequests = signal<SaleVoidRequest[]>([]);
  protected readonly transactionAnomalies = signal<PosTransactionAnomaly[]>([]);
  protected readonly handoffTargets = signal<SaleHandoffTarget[]>([]);
  protected readonly saleHandoffs = signal<SaleHandoffRecord[]>([]);
  protected readonly saleInternalNotes = signal<SaleInternalNote[]>([]);
  protected readonly handoffSaleId = signal('');
  protected readonly handoffShiftId = signal('');
  protected readonly handoffReason = signal('');
  protected readonly internalNoteDraft = signal('');
  protected readonly registers = signal<PosRegister[]>([]);
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly registerDraft = signal({ branchId: '', code: '', name: '' });
  protected readonly peripheralRegisterId = signal(''); protected readonly peripheralJson = signal('[\n  { "deviceId": "receipt-1", "kind": "receipt_printer", "name": "Printer Struk", "transport": "local_bridge", "settings": {}, "enabled": true },\n  { "deviceId": "scale-1", "kind": "scale", "name": "Timbangan", "transport": "browser_serial", "settings": {}, "enabled": false },\n  { "deviceId": "drawer-1", "kind": "cash_drawer", "name": "Laci Kas", "transport": "local_bridge", "settings": {}, "enabled": false }\n]');
  protected readonly anomalyReviewFilter = signal<'all' | 'open' | 'reviewed'>('open');
  protected readonly voidDecisionDrafts = signal<Record<string, string>>({});
  protected readonly anomalyReviewDrafts = signal<Record<string, string>>({});
  protected readonly disputeStatusDrafts = signal<Record<string, Exclude<PaymentDisputeStatus, 'open'>>>({});
  protected readonly disputeResolutionDrafts = signal<Record<string, string>>({});
  protected readonly sourceName = signal('');
  protected readonly csv = signal('reference,payment_method,amount,paid_at\n');
  protected readonly xenditFrom = signal(daysAgo(30));
  protected readonly xenditTo = signal(today());
  protected readonly paymentDisputeDraft = signal({
    saleId: '',
    paymentReference: '',
    providerReference: '',
    paymentMethod: 'qris' as PaymentDispute['paymentMethod'],
    amount: '',
    reason: '',
    evidenceSummary: '',
    responseDueAt: daysAhead(7),
  });
  private xenditSyncKey = '';
  private xenditSyncRange = '';
  protected readonly policyDraft = signal({
    currencyPerPoint: '1.00',
    spendPerEarnedPoint: '10000.00',
    silverTierPoints: '1000',
    goldTierPoints: '5000',
    platinumTierPoints: '20000',
    minimumMarginPercent: '0',
  });
  protected readonly priceSimulation = signal<PosPriceSimulation | null>(null);
  protected readonly priceSimulationLoading = signal(false);
  protected readonly loyaltyRewardDraft = signal({
    name: '',
    description: '',
    pointsCost: '100',
    quota: '10',
    startsAt: today(),
    expiresAt: '',
  });
  protected readonly giftCardDraft = signal({
    amount: '',
    expiresAt: '',
    paymentMethod: 'cash' as 'cash' | 'qris' | 'edc',
    paymentConfirmed: false,
  });
  protected readonly priceRuleDraft = signal({
    productId: '',
    customerId: '',
    warehouseId: '',
    channel: 'in_store' as PosPriceRule['channel'],
    unitPrice: '',
    expectedMonthlyUnits: '',
    priceElasticity: '-1',
    minimumQuantity: '1',
    effectiveFrom: today(),
    effectiveTo: '',
  });
  protected readonly promotionDraft = signal({
    name: '',
    code: '',
    promotionType: 'percent' as 'percent' | 'amount' | 'fixed_price' | 'bundle_amount',
    value: '',
    productId: '',
    bundleItems: [{ productId: '', quantity: 1 }],
    minimumSubtotal: '0',
    stackable: false,
    startsAt: '',
    endsAt: '',
    maxRedemptions: '',
  });
  protected readonly formatMoney = formatMoney;
  protected formatCashDenominations(
    denominations: Array<{ denomination: number; count: number }> | null | undefined,
  ): string {
    if (!denominations?.length) return '—';
    const breakdown = denominations
      .filter((entry) => entry.count > 0)
      .map((entry) => `${this.formatMoney(entry.denomination)} × ${entry.count}`)
      .join(', ');
    return breakdown || '0';
  }

  protected updateRegisterDraft(field: 'branchId' | 'code' | 'name', value: string): void {
    this.registerDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected createRegister(): void {
    const draft = this.registerDraft();
    if (!draft.branchId || !draft.code.trim() || !draft.name.trim()) {
      this.errorMessage.set('Pilih cabang dan lengkapi kode serta nama register.');
      return;
    }
    this.saving.set(true);
    this.api.createRegister({
      branchId: draft.branchId,
      code: draft.code.trim(),
      name: draft.name.trim(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (register) => {
        this.registerDraft.set({ branchId: draft.branchId, code: '', name: '' });
        this.saving.set(false);
        this.successMessage.set(`Register ${register.code} berhasil dibuat.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Register tidak dapat dibuat.'),
    });
  }

  protected deactivateRegister(register: PosRegister): void {
    if (!window.confirm(`Nonaktifkan register ${register.code} (${register.name})?`)) return;
    this.saving.set(true);
    this.api.deactivateRegister(register.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(`Register ${register.code} dinonaktifkan.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error, 'Register tidak dapat dinonaktifkan.'),
    });
  }

  protected selectPeripheralRegister(registerId: string): void {
    this.peripheralRegisterId.set(registerId);
    if (!registerId) return;
    this.api.getRegisterPeripherals(registerId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => this.peripheralJson.set(JSON.stringify(result.peripherals, null, 2)),
      error: (error: unknown) => this.fail(error, 'Konfigurasi periferal register gagal dimuat.'),
    });
  }

  protected savePeripherals(): void {
    let peripherals: Array<Record<string, unknown>>;
    try {
      const parsed: unknown = JSON.parse(this.peripheralJson());
      if (!Array.isArray(parsed)) throw new Error('not array');
      peripherals = parsed as Array<Record<string, unknown>>;
    } catch {
      this.errorMessage.set('Konfigurasi periferal harus berupa JSON array yang valid.');
      return;
    }
    if (!this.peripheralRegisterId()) { this.errorMessage.set('Pilih register untuk mengatur periferal.'); return; }
    this.saving.set(true);
    this.api.updateRegisterPeripherals(this.peripheralRegisterId(), peripherals).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => { this.saving.set(false); this.peripheralJson.set(JSON.stringify(result.peripherals, null, 2)); this.successMessage.set('Konfigurasi periferal register disimpan.'); },
      error: (error: unknown) => this.fail(error, 'Konfigurasi periferal gagal disimpan.'),
    });
  }

  protected readonly sections: Array<{ id: PosSection; label: string }> = [
    { id: 'analytics', label: 'Analitik' },
    { id: 'promotions', label: 'Promosi & Kupon' },
    { id: 'gift-cards', label: 'Gift Card' },
    { id: 'settlements', label: 'Rekonsiliasi Pembayaran' },
    { id: 'shifts', label: 'Shift Kasir' },
    { id: 'offline', label: 'Antrean Offline' },
    { id: 'policies', label: 'Kebijakan Loyalty' },
    { id: 'loyalty-rewards', label: 'Reward Loyalty' },
    { id: 'pricing', label: 'Harga per Kanal/Cabang' },
    { id: 'risk-review', label: 'Void & Anomali' },
    { id: 'handoffs', label: 'Serah Transaksi' },
    { id: 'registers', label: 'Register Fisik' },
    { id: 'readiness', label: 'Kesiapan Layanan' },
  ];

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const requested = params.get('section');
      const section = this.sections.some((item) => item.id === requested)
        ? requested as PosSection
        : 'analytics';
      if (section === this.section()) return;
      this.section.set(section);
      this.updateTitle();
      if (this.initialized) {
        this.loadReferences(section);
        this.load();
      }
    });
    this.updateTitle();
    this.loadReferences(this.section());
    this.load();
    this.initialized = true;
  }

  protected navigate(section: PosSection): void {
    this.section.set(section);
    this.updateTitle();
    void this.router.navigate(['/admin/pos', section]);
    this.loadReferences(section);
    this.load();
  }

  private loadReferences(section: PosSection): void {
    if (section === 'registers') {
      this.branchesApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (branches) => this.branches.set(branches.filter((branch) => branch.active)),
        error: (error: unknown) => this.fail(error),
      });
    }
    if (section !== 'pricing' && section !== 'promotions') return;
    if (!this.productsLoaded) {
      this.productsApi.getProducts({ page: 1, limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (page) => {
          this.products.set(page.data);
          this.productsLoaded = true;
        },
        error: (error: unknown) => this.fail(error),
      });
    }
    if (section === 'pricing' && !this.warehousesLoaded) {
      this.inventoryApi.getWarehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (warehouses) => {
          this.warehouses.set(warehouses);
          this.warehousesLoaded = true;
        },
        error: (error: unknown) => this.fail(error),
      });
    }
    if (section === 'pricing' && !this.customersLoaded) {
      this.customersApi.getCustomers({ page: 1, limit: 100, activeOnly: true })
        .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (page) => {
            this.customers.set(page.data);
            this.customersLoaded = true;
          },
          error: (error: unknown) => this.fail(error),
        });
    }
  }

  protected load(): void {
    this.errorMessage.set('');
    this.loading.set(true);
    const complete = () => this.loading.set(false);
    switch (this.section()) {
      case 'analytics':
        forkJoin({
          summary: this.api.getAnalytics(this.from(), this.to()),
          profitability: this.api.getProfitabilityAnalytics(this.from(), this.to()),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: ({ summary, profitability }) => {
            this.analytics.set(summary);
            this.profitability.set(profitability);
            complete();
          },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'registers':
        forkJoin({
          registers: this.api.listRegisters(),
          branches: this.branchesApi.list(),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: ({ registers, branches }) => {
            this.registers.set(registers);
            this.branches.set(branches.filter((branch) => branch.active));
            if (!this.registerDraft().branchId && branches.length) {
              this.registerDraft.update((draft) => ({ ...draft, branchId: branches[0].id }));
            }
            complete();
          },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'gift-cards':
        this.api.getGiftCards().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.giftCards.set(result.data); complete(); },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'promotions':
        this.api.getPromotions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (data) => { this.promotions.set(data); complete(); },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'settlements':
        forkJoin({
          imports: this.api.getSettlementImports(),
          disputes: this.api.getPaymentDisputes(),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: ({ imports, disputes }) => {
            this.imports.set(imports);
            this.paymentDisputes.set(disputes.data);
            const statusDrafts: Record<string, Exclude<PaymentDisputeStatus, 'open'>> = {};
            for (const dispute of disputes.data) {
              if (dispute.status === 'open') statusDrafts[dispute.id] = 'submitted';
              else if (dispute.status === 'submitted') statusDrafts[dispute.id] = 'won';
            }
            this.disputeStatusDrafts.set(statusDrafts);
            complete();
          },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'shifts':
        this.api.getShifts(1, 100).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (data) => { this.shifts.set(data.data); complete(); },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'handoffs':
        this.api.getSaleHandoffTargets().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (targets) => { this.handoffTargets.set(targets); complete(); },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'offline':
        this.api.getOfflineSubmissions(1, 100).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (data) => { this.submissions.set(data.data); complete(); },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'risk-review':
        forkJoin({
          voids: this.api.getSaleVoidRequests('pending'),
          anomalies: this.api.getTransactionAnomalies(this.anomalyReviewFilter()),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: ({ voids, anomalies }) => {
            this.saleVoidRequests.set(voids.data);
            this.transactionAnomalies.set(anomalies.data);
            complete();
          },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'policies':
        this.api.getBusinessPolicy().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (policy) => {
            this.businessPolicy.set(policy);
            this.policyDraft.set({
              currencyPerPoint: policy.currencyPerPoint,
              spendPerEarnedPoint: policy.spendPerEarnedPoint,
              silverTierPoints: String(policy.silverTierPoints),
              goldTierPoints: String(policy.goldTierPoints),
              platinumTierPoints: String(policy.platinumTierPoints),
              minimumMarginPercent: String(policy.minimumMarginPercent ?? 0),
            });
            complete();
          },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'loyalty-rewards':
        forkJoin({
          rewards: this.api.getLoyaltyRewards(1, 100),
          redemptions: this.api.getLoyaltyRedemptions(1, 100),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: ({ rewards, redemptions }) => {
            this.loyaltyRewards.set(rewards.data);
            this.loyaltyRedemptions.set(redemptions.data);
            complete();
          },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
      case 'readiness':
        this.api.getReadiness().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (status) => { this.readiness.set(status); complete(); },
          error: (error: unknown) => this.fail(error, complete),
        });
        this.api.getOperationsMonitoringStatus().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (status) => this.operationsMonitoring.set(status),
          error: (error: unknown) => this.fail(error),
        });
        this.recentErrorsLoading.set(true);
        this.recentErrorsError.set('');
        this.api.getRecentErrors().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (entries) => {
            this.recentErrors.set(entries);
            this.recentErrorsLoading.set(false);
          },
          error: (error: unknown) => {
            this.recentErrorsError.set(apiErrorMessage(error, 'Gagal memuat log error.'));
            this.recentErrorsLoading.set(false);
          },
        });
        this.loadBackupStatus();
        break;
      case 'pricing':
        this.api.getPriceRules().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => { this.priceRules.set(result.data); complete(); },
          error: (error: unknown) => this.fail(error, complete),
        });
        break;
    }
  }

  protected createDatabaseBackup(): void {
    this.backupActionLoading.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.createDatabaseBackup().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (backup) => {
        this.successMessage.set(`Backup berhasil dibuat: ${backup.fileName}`);
        this.backupActionLoading.set(false);
        this.loadBackupStatus();
      },
      error: (error: unknown) => {
        this.fail(error);
        this.backupActionLoading.set(false);
      },
    });
  }

  protected testDatabaseBackupRestore(): void {
    if (!window.confirm('Uji restore akan membuat database sementara, memverifikasi tabel, lalu menghapus database sementara itu. Lanjutkan?')) {
      return;
    }
    this.backupActionLoading.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.testDatabaseBackupRestore().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.restoreTestResult.set(result);
        this.successMessage.set(`Uji restore berhasil; ${result.restoredTableCount} tabel diverifikasi.`);
        this.backupActionLoading.set(false);
      },
      error: (error: unknown) => {
        this.fail(error);
        this.backupActionLoading.set(false);
      },
    });
  }

  protected sendOperationalAlertTest(): void {
    this.alertTestLoading.set(true);
    this.api.sendOperationsAlertTest().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.alertTestLoading.set(false);
        this.successMessage.set(`Alert uji berhasil dikirim melalui ${result.provider}.`);
        this.api.getOperationsMonitoringStatus().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (status) => this.operationsMonitoring.set(status),
          error: (error: unknown) => this.fail(error),
        });
      },
      error: (error: unknown) => {
        this.alertTestLoading.set(false);
        this.fail(error);
      },
    });
  }

  protected exportAuditLogs(): void {
    const from = this.auditExportFrom();
    const to = this.auditExportTo();
    if (!from || !to || from > to ||
        (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) > 366 * 86400000) {
      this.errorMessage.set('Pilih rentang ekspor audit maksimal 366 hari.');
      return;
    }
    this.auditExportLoading.set(true);
    this.api.exportAuditLogs(from, to).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (csv) => {
        const url = URL.createObjectURL(csv);
        const link = document.createElement('a');
        link.href = url;
        link.download = `audit-logs-${from}-to-${to}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        this.auditExportLoading.set(false);
        this.successMessage.set('Ekspor log audit berhasil diunduh.');
      },
      error: (error: unknown) => {
        this.auditExportLoading.set(false);
        this.fail(error, 'Ekspor log audit gagal.');
      },
    });
  }

  protected saveBusinessPolicy(): void {
    const draft = this.policyDraft();
    const silver = Number(draft.silverTierPoints);
    const gold = Number(draft.goldTierPoints);
    const platinum = Number(draft.platinumTierPoints);
    const minimumMargin = Number(draft.minimumMarginPercent);
    if (!draft.currencyPerPoint || Number(draft.currencyPerPoint) <= 0 ||
        !draft.spendPerEarnedPoint || Number(draft.spendPerEarnedPoint) <= 0 ||
        !Number.isInteger(silver) || !Number.isInteger(gold) || !Number.isInteger(platinum) ||
        silver <= 0 || gold <= silver || platinum <= gold ||
        !Number.isFinite(minimumMargin) || minimumMargin < 0 || minimumMargin > 100) {
      this.errorMessage.set('Nilai loyalty harus valid, ambang tier harus meningkat, dan margin minimum harus antara 0-100%.');
      return;
    }
    this.saving.set(true);
    this.api.updateBusinessPolicy({
      currencyPerPoint: draft.currencyPerPoint,
      spendPerEarnedPoint: draft.spendPerEarnedPoint,
      silverTierPoints: silver,
      goldTierPoints: gold,
      platinumTierPoints: platinum,
      minimumMarginPercent: draft.minimumMarginPercent,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (policy) => {
        this.businessPolicy.set(policy);
        this.saving.set(false);
        this.successMessage.set('Kebijakan loyalty berhasil disimpan.');
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected updatePolicy<K extends keyof ReturnType<typeof this.policyDraft>>(
    field: K,
    value: ReturnType<typeof this.policyDraft>[K],
  ): void {
    this.policyDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updateLoyaltyReward<K extends keyof ReturnType<typeof this.loyaltyRewardDraft>>(
    field: K,
    value: ReturnType<typeof this.loyaltyRewardDraft>[K],
  ): void {
    this.loyaltyRewardDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected createLoyaltyReward(): void {
    const draft = this.loyaltyRewardDraft();
    const pointsCost = Number(draft.pointsCost);
    const quota = Number(draft.quota);
    if (!draft.name.trim() || !Number.isSafeInteger(pointsCost) || pointsCost < 1 ||
        !Number.isSafeInteger(quota) || quota < 1 ||
        (draft.expiresAt && draft.expiresAt <= draft.startsAt)) {
      this.errorMessage.set('Nama, biaya poin, kuota, dan rentang tanggal reward harus valid.');
      return;
    }
    this.saving.set(true);
    this.api.createLoyaltyReward({
      name: draft.name.trim(),
      ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
      pointsCost,
      quota,
      startsAt: new Date(`${draft.startsAt}T00:00:00+07:00`).toISOString(),
      ...(draft.expiresAt ? { expiresAt: new Date(`${draft.expiresAt}T23:59:59+07:00`).toISOString() } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Reward loyalty berhasil dibuat.');
        this.loyaltyRewardDraft.update((current) => ({ ...current, name: '', description: '' }));
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected toggleLoyaltyReward(reward: LoyaltyReward): void {
    this.saving.set(true);
    this.api.updateLoyaltyReward(reward.id, { active: !reward.active }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(reward.active ? 'Reward dinonaktifkan.' : 'Reward diaktifkan.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected fulfillLoyaltyRedemption(redemption: LoyaltyRewardRedemption): void {
    this.saving.set(true);
    this.api.fulfillLoyaltyRedemption(redemption.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Penukaran reward ditandai selesai.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected updatePriceRule<K extends keyof ReturnType<typeof this.priceRuleDraft>>(
    field: K,
    value: ReturnType<typeof this.priceRuleDraft>[K],
  ): void {
    this.priceRuleDraft.update((draft) => ({ ...draft, [field]: value }));
    this.priceSimulation.set(null);
  }

  protected simulatePriceChange(): void {
    const draft = this.priceRuleDraft();
    if (!draft.productId || !draft.unitPrice || !Number.isFinite(Number(draft.unitPrice)) || Number(draft.unitPrice) <= 0 ||
        !draft.expectedMonthlyUnits || !Number.isFinite(Number(draft.expectedMonthlyUnits)) || Number(draft.expectedMonthlyUnits) <= 0 ||
        !Number.isFinite(Number(draft.priceElasticity)) || Number(draft.priceElasticity) < -5 || Number(draft.priceElasticity) > 0) {
      this.errorMessage.set('Isi produk, harga, estimasi unit bulanan, dan elastisitas antara -5 sampai 0.');
      return;
    }
    this.priceSimulation.set(null);
    this.priceSimulationLoading.set(true);
    this.api.simulatePriceChange({
      productId: draft.productId,
      unitPrice: draft.unitPrice,
      expectedMonthlyUnits: Number(draft.expectedMonthlyUnits),
      priceElasticity: Number(draft.priceElasticity),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (simulation) => {
        this.priceSimulation.set(simulation);
        this.priceSimulationLoading.set(false);
      },
      error: (error: unknown) => {
        this.priceSimulationLoading.set(false);
        this.fail(error, 'Simulasi perubahan harga gagal.');
      },
    });
  }

  protected createPriceRule(): void {
    const draft = this.priceRuleDraft();
    if (!draft.productId || !draft.unitPrice || !draft.effectiveFrom ||
        (draft.effectiveTo && draft.effectiveTo < draft.effectiveFrom)) {
      this.errorMessage.set('Pilih produk, harga, dan rentang tanggal yang valid.');
      return;
    }
    this.saving.set(true);
    this.api.createPriceRule({
      productId: draft.productId,
      ...(draft.customerId ? { customerId: draft.customerId } : {}),
      ...(draft.warehouseId ? { warehouseId: draft.warehouseId } : {}),
      channel: draft.channel,
      unitPrice: draft.unitPrice,
      minimumQuantity: Number(draft.minimumQuantity),
      effectiveFrom: draft.effectiveFrom,
      ...(draft.effectiveTo ? { effectiveTo: draft.effectiveTo } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Jadwal harga berhasil dibuat.');
        this.priceRuleDraft.update((current) => ({ ...current, unitPrice: '' }));
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected archivePriceRule(rule: PosPriceRule): void {
    this.saving.set(true);
    this.api.archivePriceRule(rule.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Aturan harga dinonaktifkan.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected updatePromotion<K extends keyof ReturnType<typeof this.promotionDraft>>(field: K, value: ReturnType<typeof this.promotionDraft>[K]): void {
    this.promotionDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updatePromotionType(value: ReturnType<typeof this.promotionDraft>['promotionType']): void {
    this.promotionDraft.update((draft) => ({
      ...draft,
      promotionType: value,
      code: value === 'bundle_amount' ? '' : draft.code,
      productId: value === 'fixed_price' ? draft.productId : '',
      stackable: value === 'bundle_amount' ? false : draft.stackable,
    }));
  }

  protected updateBundleItem(index: number, field: 'productId' | 'quantity', value: string | number): void {
    this.promotionDraft.update((draft) => ({
      ...draft,
      bundleItems: draft.bundleItems.map((item, itemIndex) => itemIndex === index
        ? { ...item, [field]: value }
        : item),
    }));
  }

  protected addBundleItem(): void {
    this.promotionDraft.update((draft) => ({
      ...draft,
      bundleItems: [...draft.bundleItems, { productId: '', quantity: 1 }],
    }));
  }

  protected removeBundleItem(index: number): void {
    this.promotionDraft.update((draft) => ({
      ...draft,
      bundleItems: draft.bundleItems.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  protected createPromotion(): void {
    const draft = this.promotionDraft();
    if (!draft.name.trim() || !draft.value || !draft.startsAt || !draft.endsAt) {
      this.errorMessage.set('Lengkapi nama, nilai, periode promosi.');
      return;
    }
    if (draft.promotionType === 'bundle_amount' &&
        (draft.bundleItems.length === 0 || draft.bundleItems.some((item) => !item.productId || item.quantity < 1) ||
          new Set(draft.bundleItems.map((item) => item.productId)).size !== draft.bundleItems.length)) {
      this.errorMessage.set('Pilih produk bundle yang berbeda dan jumlah minimal satu untuk setiap produk.');
      return;
    }
    this.saving.set(true);
    this.api.createPromotion({
      name: draft.name.trim(),
      ...(draft.code.trim() ? { code: draft.code.trim().toUpperCase() } : {}),
      promotionType: draft.promotionType,
      value: draft.value,
      ...(draft.productId.trim() ? { productId: draft.productId.trim() } : {}),
      ...(draft.promotionType === 'bundle_amount' ? { bundleItems: draft.bundleItems } : {}),
      minimumSubtotal: draft.minimumSubtotal || '0',
      stackable: draft.promotionType === 'bundle_amount' ? false : draft.stackable,
      startsAt: new Date(draft.startsAt).toISOString(),
      endsAt: new Date(draft.endsAt).toISOString(),
      ...(draft.maxRedemptions ? { maxRedemptions: Number(draft.maxRedemptions) } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Promosi berhasil disimpan.');
        this.promotionDraft.update((value) => ({
          ...value,
          name: '',
          code: '',
          bundleItems: [{ productId: '', quantity: 1 }],
        }));
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected updateGiftCard<K extends keyof ReturnType<typeof this.giftCardDraft>>(
    field: K,
    value: ReturnType<typeof this.giftCardDraft>[K],
  ): void {
    this.giftCardDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected setGiftCardPaymentMethod(value: 'cash' | 'qris' | 'edc'): void {
    this.giftCardDraft.update((draft) => ({ ...draft, paymentMethod: value, paymentConfirmed: false }));
  }

  protected issueGiftCard(): void {
    const draft = this.giftCardDraft();
    if (!draft.amount || Number(draft.amount) <= 0) {
      this.errorMessage.set('Masukkan nilai gift card yang lebih besar dari nol.');
      return;
    }
    this.saving.set(true);
    this.api.issueGiftCard({
      amount: draft.amount,
      paymentMethod: draft.paymentMethod,
      paymentConfirmed: draft.paymentConfirmed,
      ...(draft.expiresAt ? { expiresAt: new Date(draft.expiresAt).toISOString() } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (card) => {
        this.saving.set(false);
        this.issuedGiftCardCode.set(card.code ?? '');
        this.successMessage.set('Gift card diterbitkan dan jurnal liabilitas berhasil dicatat. Simpan kode ini; kode lengkap tidak ditampilkan lagi.');
        this.giftCardDraft.update((value) => ({ ...value, amount: '', expiresAt: '' }));
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected showGiftCardHistory(card: PosGiftCard): void {
    this.api.getGiftCardHistory(card.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (history) => this.giftCardHistory.set(history),
      error: (error: unknown) => this.fail(error),
    });
  }

  protected importSettlement(): void {
    if (!this.sourceName().trim() || !this.csv().trim()) {
      this.errorMessage.set('Isi nama file/sumber dan konten CSV.');
      return;
    }
    this.saving.set(true);
    this.api.importSettlementCsv(this.sourceName().trim(), this.csv()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.successMessage.set(`Impor selesai: ${result.matchedCount} cocok, ${result.unmatchedCount} perlu ditinjau. Tidak ada pembayaran yang diubah.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected syncXenditSettlements(): void {
    const from = this.xenditFrom();
    const to = this.xenditTo();
    if (!from || !to || from > to) {
      this.errorMessage.set('Pilih rentang tanggal Xendit yang valid.');
      return;
    }
    if (this.xenditSyncRange !== `${from}:${to}`) {
      this.xenditSyncRange = `${from}:${to}`;
      this.xenditSyncKey = crypto.randomUUID();
    }
    this.saving.set(true);
    this.api.syncXenditSettlements({
      from,
      to,
      idempotencyKey: this.xenditSyncKey,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.xenditSyncKey = '';
        this.xenditSyncRange = '';
        this.saving.set(false);
        this.successMessage.set(`Sinkronisasi Xendit selesai: ${result.matchedCount} cocok, ${result.unmatchedCount} perlu ditinjau. Data provider tidak mengubah status pembayaran POS.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected updatePaymentDispute<K extends keyof ReturnType<typeof this.paymentDisputeDraft>>(
    field: K,
    value: ReturnType<typeof this.paymentDisputeDraft>[K],
  ): void {
    this.paymentDisputeDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected createPaymentDispute(): void {
    const draft = this.paymentDisputeDraft();
    if (!draft.paymentReference.trim() || !draft.amount || Number(draft.amount) <= 0 ||
        !draft.reason.trim() || !draft.evidenceSummary.trim() || !draft.responseDueAt) {
      this.errorMessage.set('Lengkapi referensi, nominal, alasan, bukti, dan tenggat tanggapan sengketa.');
      return;
    }
    this.saving.set(true);
    this.api.createPaymentDispute({
      ...(draft.saleId.trim() ? { saleId: draft.saleId.trim() } : {}),
      paymentReference: draft.paymentReference.trim(),
      ...(draft.providerReference.trim() ? { providerReference: draft.providerReference.trim() } : {}),
      paymentMethod: draft.paymentMethod,
      amount: draft.amount,
      reason: draft.reason.trim(),
      evidenceSummary: draft.evidenceSummary.trim(),
      responseDueAt: `${draft.responseDueAt}T23:59:59.000Z`,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.paymentDisputeDraft.update((value) => ({
          ...value,
          saleId: '',
          paymentReference: '',
          providerReference: '',
          amount: '',
          reason: '',
          evidenceSummary: '',
        }));
        this.successMessage.set('Sengketa pembayaran dicatat beserta tenggat dan bukti.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected updatePaymentDisputeStatus(id: string, value: string): void {
    if (value !== 'submitted' && value !== 'won' && value !== 'lost' && value !== 'withdrawn') return;
    this.disputeStatusDrafts.update((draft) => ({ ...draft, [id]: value }));
  }

  protected updatePaymentDisputeResolution(id: string, value: string): void {
    this.disputeResolutionDrafts.update((draft) => ({ ...draft, [id]: value }));
  }

  protected changePaymentDisputeStatus(dispute: PaymentDispute): void {
    const status = this.disputeStatusDrafts()[dispute.id];
    const resolutionNote = this.disputeResolutionDrafts()[dispute.id]?.trim();
    if (!status || (['won', 'lost', 'withdrawn'].includes(status) && !resolutionNote)) {
      this.errorMessage.set('Isi catatan hasil untuk menutup atau menarik sengketa.');
      return;
    }
    this.saving.set(true);
    this.api.changePaymentDisputeStatus(dispute.id, {
      status,
      ...(resolutionNote ? { resolutionNote } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Status sengketa dan riwayat tindak lanjut diperbarui.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected nextPaymentDisputeStatuses(status: PaymentDisputeStatus): Array<Exclude<PaymentDisputeStatus, 'open'>> {
    if (status === 'open') return ['submitted', 'withdrawn'];
    if (status === 'submitted') return ['won', 'lost', 'withdrawn'];
    return [];
  }

  protected updateVoidDecision(id: string, value: string): void {
    this.voidDecisionDrafts.update((draft) => ({ ...draft, [id]: value }));
  }

  protected decideVoidRequest(request: SaleVoidRequest, status: 'approved' | 'rejected'): void {
    const decisionNote = this.voidDecisionDrafts()[request.id]?.trim();
    if (!decisionNote) {
      this.errorMessage.set('Catatan keputusan void wajib diisi.');
      return;
    }
    const finalApproval = (request.approvalStep ?? 0) >= 1;
    if (status === 'approved' && !window.confirm(finalApproval
      ? 'Persetujuan tahap kedua akan mencatat refund penuh, mengembalikan barang ke stok, dan menandai transaksi void. Lanjutkan?'
      : 'Persetujuan tahap pertama hanya mencatat review. Admin lain harus menyetujui sebelum refund dan perubahan stok dilakukan. Lanjutkan?')) return;
    this.saving.set(true);
    this.api.decideSaleVoidRequest(request.id, { status, decisionNote })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.saving.set(false);
          this.successMessage.set(status === 'approved'
            ? (finalApproval ? 'Void disetujui; refund penuh dan pengembalian stok tercatat.' : 'Persetujuan tahap pertama dicatat; menunggu admin kedua.')
            : 'Pengajuan void ditolak dengan catatan keputusan.');
          this.load();
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected updateAnomalyReview(id: string, value: string): void {
    this.anomalyReviewDrafts.update((draft) => ({ ...draft, [id]: value }));
  }

  protected reviewAnomaly(anomaly: PosTransactionAnomaly): void {
    const note = this.anomalyReviewDrafts()[`${anomaly.eventType}:${anomaly.eventId}`]?.trim();
    if (!note) {
      this.errorMessage.set('Catatan review wajib diisi agar keputusan dapat dijelaskan.');
      return;
    }
    const status = anomaly.reviewStatus === 'open' ? 'reviewed' : 'open';
    this.saving.set(true);
    this.api.reviewTransactionAnomaly({
      eventType: anomaly.eventType,
      eventId: anomaly.eventId,
      status,
      note,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set(status === 'reviewed' ? 'Anomali ditandai telah ditinjau.' : 'Anomali dibuka kembali untuk ditinjau.');
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected setAnomalyReviewFilter(status: 'all' | 'open' | 'reviewed'): void {
    this.anomalyReviewFilter.set(status);
    this.load();
  }

  protected syncSubmission(submission: OfflineSubmission): void {
    this.saving.set(true);
    this.api.syncOfflineSale(submission.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.successMessage.set(`Transaksi ${submission.idempotencyKey.slice(0, 8)} disinkronkan; status pembayaran ${result.status}.`);
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected loadSaleOperations(): void {
    const saleId = this.handoffSaleId().trim();
    if (!saleId) return;
    this.loading.set(true);
    forkJoin({ handoffs: this.api.getSaleHandoffs(saleId), notes: this.api.getSaleInternalNotes(saleId) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ handoffs, notes }) => { this.saleHandoffs.set(handoffs); this.saleInternalNotes.set(notes); this.loading.set(false); },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected handoffTransaction(): void {
    const saleId = this.handoffSaleId().trim();
    if (!saleId || !this.handoffShiftId() || !this.handoffReason().trim()) {
      this.errorMessage.set('Isi ID transaksi, shift tujuan, dan alasan pemindahan.'); return;
    }
    this.saving.set(true);
    this.api.handoffSale(saleId, { toShiftId: this.handoffShiftId(), reason: this.handoffReason().trim() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.saving.set(false); this.successMessage.set('Permintaan terkirim. Transaksi berpindah setelah kasir tujuan menyetujuinya.'); this.loadSaleOperations(); },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected addInternalSaleNote(): void {
    const saleId = this.handoffSaleId().trim();
    const note = this.internalNoteDraft().trim();
    if (!saleId || !note) { this.errorMessage.set('Isi ID transaksi dan catatan internal.'); return; }
    this.saving.set(true);
    this.api.addSaleInternalNote(saleId, note).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.internalNoteDraft.set(''); this.successMessage.set('Catatan internal ditambahkan.'); this.loadSaleOperations(); },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected decideHandoff(handoff: SaleHandoffRecord, decision: 'accepted' | 'rejected'): void {
    this.saving.set(true);
    this.api.decideSaleHandoff(handoff.id, decision).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.successMessage.set(decision === 'accepted' ? 'Pemindahan disetujui; transaksi kini ada pada shift Anda.' : 'Permintaan pemindahan ditolak.'); this.loadSaleOperations(); },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']), error: () => void this.router.navigate(['/login']) });
  }

  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
  protected productName(id: string | null): string {
    return this.products().find((product) => product.id === id)?.name ?? 'Semua';
  }
  protected promotionProductsLabel(promotion: PosPromotion): string {
    if (promotion.promotionType !== 'bundle_amount') return this.productName(promotion.productId);
    return (promotion.bundleItems ?? [])
      .map((item) => `${item.quantity} × ${this.productName(item.productId)}`)
      .join(', ');
  }
  protected warehouseName(id: string | null): string {
    return id ? this.warehouses().find((warehouse) => warehouse.id === id)?.name ?? id : 'Semua cabang';
  }
  protected customerName(id: string | null): string {
    return id ? this.customers().find((customer) => customer.id === id)?.companyName
      ?? this.customers().find((customer) => customer.id === id)?.name ?? id : 'Semua customer';
  }

  private updateTitle(): void {
    this.title.set(this.sections.find((item) => item.id === this.section())?.label ?? 'POS');
  }

  private loadBackupStatus(): void {
    this.api.getDatabaseBackupStatus().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (status) => this.backupStatus.set(status),
      error: (error: unknown) => this.fail(error),
    });
  }

  private fail(error: unknown, completeOrFallback?: (() => void) | string): void {
    const fallback = typeof completeOrFallback === 'string'
      ? completeOrFallback
      : 'Permintaan POS gagal.';
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.saving.set(false);
    if (typeof completeOrFallback === 'function') completeOrFallback();
  }
}
