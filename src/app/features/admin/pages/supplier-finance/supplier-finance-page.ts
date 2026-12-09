import { DatePipe, CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingApiService } from '../../../../core/data-access/accounting-api.service';
import { SupplierFinanceApiService } from '../../../../core/data-access/supplier-finance-api.service';
import { VendorApiService } from '../../../../core/data-access/vendor-api.service';
import { AccountingOpenItem } from '../../domain/models/accounting.models';
import { Vendor } from '../../domain/models/vendor.models';
import { SupplierPaymentBatch, SupplierReconciliation, SupplierStatementLineInput, SupplierStatementPreview } from '../../domain/models/supplier-finance.models';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, imports: [CurrencyPipe, DatePipe, FormsModule, UiAdminShell], selector: 'app-supplier-finance-page', templateUrl: './supplier-finance-page.html', styleUrl: './supplier-finance-page.scss' })
export class SupplierFinancePage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly api = inject(SupplierFinanceApiService);
  private readonly accountingApi = inject(AccountingApiService);
  private readonly vendorApi = inject(VendorApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly payables = signal<AccountingOpenItem[]>([]);
  protected readonly reconciliations = signal<SupplierReconciliation[]>([]);
  protected readonly selectedItemIds = signal<string[]>([]);
  protected readonly statementLines = signal<SupplierStatementLineInput[]>([{ invoiceReference: '', amount: 0 }]);
  protected readonly preview = signal<SupplierStatementPreview | null>(null);
  protected readonly latestBatch = signal<SupplierPaymentBatch | null>(null);
  protected readonly vendorId = signal('');
  protected readonly statementReference = signal('');
  protected readonly statementDate = signal(new Date().toISOString().slice(0, 10));
  protected readonly batchReference = signal(`PAY-${new Date().toISOString().slice(0, 10)}`);
  protected readonly paymentDate = signal(new Date().toISOString().slice(0, 10));
  protected readonly cashAvailable = signal<number | null>(null);
  protected readonly discountPercent = signal(0);
  protected readonly discountDeadline = signal('');
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void {
    this.vendorApi.getVendors({ page: 1, limit: 100, activeOnly: true }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => this.vendors.set(page.data), error: (error: unknown) => this.fail(error, 'Supplier tidak dapat dimuat.'),
    });
    this.accountingApi.getOpenItems('payable').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.payables.set(items.filter((item) => item.status !== 'paid')),
      error: (error: unknown) => this.fail(error, 'Invoice supplier tidak dapat dimuat.'),
    });
    this.loadReconciliations();
  }
  protected loadReconciliations(): void {
    this.api.listReconciliations().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.reconciliations.set(rows), error: (error: unknown) => this.fail(error, 'Rekonsiliasi supplier tidak dapat dimuat.'),
    });
  }
  protected updateLine(index: number, field: keyof SupplierStatementLineInput, value: string | number): void {
    this.statementLines.update((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row));
    this.preview.set(null);
  }
  protected addLine(): void { this.statementLines.update((rows) => [...rows, { invoiceReference: '', amount: 0 }]); }
  protected removeLine(index: number): void {
    this.statementLines.update((rows) => rows.length > 1 ? rows.filter((_, rowIndex) => rowIndex !== index) : rows);
    this.preview.set(null);
  }
  protected previewStatement(): void {
    const input = this.statementInput(); if (!input) return; this.saving.set(true);
    this.api.preview(input).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => { this.preview.set(result); this.saving.set(false); }, error: (error: unknown) => this.fail(error, 'Pencocokan statement gagal.'),
    });
  }
  protected saveReconciliation(): void {
    const input = this.statementInput(); if (!input) return; this.saving.set(true);
    this.api.reconcile(input).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.successMessage.set('Hasil rekonsiliasi tersimpan.'); this.preview.set(null); this.loadReconciliations(); },
      error: (error: unknown) => this.fail(error, 'Rekonsiliasi tidak dapat disimpan.'),
    });
  }
  protected togglePayable(item: AccountingOpenItem): void {
    this.selectedItemIds.update((ids) => ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id]);
  }
  protected createBatch(): void {
    if (!this.selectedItemIds().length || !this.batchReference().trim()) { this.errorMessage.set('Pilih minimal satu invoice dan isi referensi batch.'); return; }
    this.saving.set(true);
    this.api.createPaymentBatch({ batchReference: this.batchReference().trim(), paymentDate: this.paymentDate(), cashAvailable: this.cashAvailable(),
      items: this.selectedItemIds().map((openItemId) => ({ openItemId, discountPercent: this.discountPercent(), discountDeadline: this.discountDeadline() || null }))
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (batch) => { this.saving.set(false); this.latestBatch.set(batch); this.successMessage.set(`Draft ${batch.batchReference} dibuat · penghematan Rp ${batch.discountTotal}.`); this.selectedItemIds.set([]); },
      error: (error: unknown) => this.fail(error, 'Batch pembayaran tidak dapat dibuat.'),
    });
  }
  protected reviewBatch(): void {
    const batch = this.latestBatch(); if (!batch) return; this.saving.set(true);
    this.api.reviewPaymentBatch(batch.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (reviewed) => { this.latestBatch.set(reviewed); this.saving.set(false); this.successMessage.set(`Total ${reviewed.batchReference}: Rp ${reviewed.netTotal}. Status ditinjau.`); },
      error: (error: unknown) => this.fail(error, 'Batch tidak dapat ditinjau.'),
    });
  }
  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
  private statementInput() {
    const lines = this.statementLines().filter((line) => line.invoiceReference.trim() && Number(line.amount) > 0);
    if (!this.vendorId() || !this.statementReference().trim() || !lines.length) { this.errorMessage.set('Pilih supplier, isi referensi statement, dan tambahkan baris invoice yang valid.'); return null; }
    this.errorMessage.set('');
    return { vendorId: this.vendorId(), statementReference: this.statementReference().trim(), statementDate: this.statementDate(), lines };
  }
  private fail(error: unknown, fallback: string): void { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, fallback)); }
}
