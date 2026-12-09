import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { SalesReturnApiService } from '../../../../core/data-access/sales-return-api.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import {
  ReturnableSale,
  CustomerReturnRequestRecord,
  SalesExchangeRequest,
  SalesReturn,
  SalesReturnRequest,
} from '../../domain/models/sales-return.models';
import { Product } from '../../../../shared/models/product.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';
import { importSpreadsheetRows } from '../../../../shared/utils/spreadsheet-import';

interface PreparedReturn {
  saleId: string;
  estimatedRefund: number;
  request: SalesReturnRequest;
  idempotencyKey: string;
  sourceRows: number[];
}

interface ReturnImportGroup {
  reason: string;
  method: 'original' | 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'store_credit';
  lines: Map<string, { quantity: number; restock: boolean; serialNumbers: string[] }>;
  sourceRows: number[];
}

const salesReturnImportColumns: SpreadsheetImportColumn[] = [
  { key: 'saleId', label: 'ID Penjualan', required: true },
  { key: 'saleItemId', label: 'ID Baris Penjualan', required: true },
  { key: 'quantity', label: 'Jumlah Retur', required: true, type: 'number' },
  { key: 'restock', label: 'Kembalikan ke Stok', type: 'boolean' },
  { key: 'serialNumbers', label: 'Nomor Seri (pisahkan koma)' },
  { key: 'reason', label: 'Alasan Retur', required: true },
  { key: 'refundPaymentMethod', label: 'Metode Refund' },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton, UiFormField, UiPagination, SpreadsheetImport],
  selector: 'app-sales-returns-page',
  styleUrl: './sales-returns-page.scss',
  templateUrl: './sales-returns-page.html',
})
export class SalesReturnsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(SalesReturnApiService);
  private readonly posApi = inject(PosApiService);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;
  protected readonly saleIdInput = signal('');
  protected readonly sale = signal<ReturnableSale | null>(null);
  protected readonly quantities = signal<Record<string, number>>({});
  protected readonly restock = signal<Record<string, boolean>>({});
  protected readonly serials = signal<Record<string, string>>({});
  protected readonly reason = signal('');
  protected readonly refundMethod = signal<'original' | 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'store_credit'>('original');
  protected readonly exchangeMode = signal(false);
  protected readonly productSearch = signal('');
  protected readonly products = signal<Product[]>([]);
  protected readonly replacementProductId = signal('');
  protected readonly replacementItems = signal<Array<{ product: Product; quantity: number }>>([]);
  protected readonly replacementPaymentMethod = signal<'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc'>('cash');
  protected readonly replacementAmountPaid = signal('0');
  protected readonly loadingProducts = signal(false);
  protected readonly returns = signal<SalesReturn[]>([]);
  protected readonly returnRequests = signal<CustomerReturnRequestRecord[]>([]);
  protected readonly page = signal(1);
  protected readonly pageSize = 10;
  protected readonly total = signal(0);
  protected readonly loadingSale = signal(false);
  protected readonly loadingReturns = signal(false);
  protected readonly loadingRequests = signal(false);
  protected readonly reviewingRequestId = signal('');
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly returnImportColumns = salesReturnImportColumns;
  protected readonly preparedReturns = signal<PreparedReturn[]>([]);
  protected readonly importingReturns = signal(false);
  protected readonly preparingReturns = signal(false);
  private idempotencyKey = '';

  ngOnInit(): void {
    this.loadReturns();
    this.loadRequests();
  }

  protected reviewRequest(request: CustomerReturnRequestRecord, status: 'approved' | 'rejected'): void {
    if (this.reviewingRequestId()) return;
    this.reviewingRequestId.set(request.id);
    this.errorMessage.set('');
    this.api.reviewCustomerRequest(request.id, { status }).subscribe({
      next: () => {
        this.reviewingRequestId.set('');
        this.successMessage.set(status === 'approved'
          ? 'Pengajuan disetujui dan retur telah diproses.'
          : 'Pengajuan retur ditolak.');
        this.loadRequests();
        this.loadReturns();
      },
      error: (error: unknown) => {
        this.reviewingRequestId.set('');
        this.fail(error, 'Pengajuan retur tidak dapat ditinjau.');
      },
    });
  }

  protected updateSaleId(value: string): void {
    this.saleIdInput.set(value);
  }

  protected lookupSale(): void {
    const saleId = this.saleIdInput().trim();
    if (!saleId) {
      this.errorMessage.set('Masukkan ID transaksi untuk mencari penjualan.');
      return;
    }
    this.loadSale(saleId, true);
  }

  protected prepareReturnImport(rows: SpreadsheetRecord[]): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.preparedReturns.set([]);
    const groups = new Map<string, ReturnImportGroup>();

    try {
      for (const [index, row] of rows.entries()) {
        const saleId = String(row['saleId'] ?? '').trim();
        const saleItemId = String(row['saleItemId'] ?? '').trim();
        const reason = String(row['reason'] ?? '').trim();
        const quantity = Number(row['quantity']);
        const methodText = String(row['refundPaymentMethod'] ?? 'original').trim() || 'original';
        if (reason.length < 3) throw new Error('Alasan retur harus minimal 3 karakter.');
        if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error(`Jumlah retur pada penjualan ${saleId} harus berupa bilangan bulat positif.`);
        if (!isRefundMethod(methodText)) throw new Error(`Metode refund pada penjualan ${saleId} tidak valid.`);
        const group = groups.get(saleId);
        if (group && (group.reason !== reason || group.method !== methodText)) {
          throw new Error(`Alasan dan metode refund harus sama untuk seluruh baris penjualan ${saleId}.`);
        }
        const current: ReturnImportGroup = group ?? {
          reason, method: methodText, lines: new Map<string, { quantity: number; restock: boolean; serialNumbers: string[] }>(), sourceRows: [],
        };
        current.sourceRows.push(index + 2);
        const line = current.lines.get(saleItemId);
        const serialNumbers = String(row['serialNumbers'] ?? '')
          .split(/[\n,;]+/)
          .map((serial) => serial.trim())
          .filter(Boolean);
        const restock = row['restock'] === true;
        if (line && line.restock !== restock) throw new Error(`Pilihan stok kembali berbeda pada baris ${saleItemId}.`);
        current.lines.set(saleItemId, {
          quantity: (line?.quantity ?? 0) + quantity,
          restock,
          serialNumbers: [...(line?.serialNumbers ?? []), ...serialNumbers],
        });
        groups.set(saleId, current);
      }
      if (!groups.size) throw new Error('Tidak ada baris retur untuk diproses.');
      if ([...groups.keys()].some((saleId) => !saleId)) throw new Error('ID penjualan wajib diisi.');
      if ([...groups.values()].some((group) => [...group.lines.keys()].some((id) => !id))) {
        throw new Error('ID baris penjualan wajib diisi.');
      }
    } catch (error: unknown) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Data impor retur tidak valid.');
      return;
    }

    this.preparingReturns.set(true);
    const saleIds = [...groups.keys()];
    forkJoin(saleIds.map((saleId) => this.api.getReturnableSale(saleId))).subscribe({
      next: (sales) => {
        try {
          const prepared = sales.map((sale, index): PreparedReturn => {
            const group = groups.get(saleIds[index]);
            if (!group) throw new Error(`Data retur untuk penjualan ${sale.id} tidak ditemukan.`);
            const items: SalesReturnRequest['items'] = [];
            let estimatedRefund = 0;
            for (const [saleItemId, requested] of group.lines) {
              const item = sale.items.find((candidate) => candidate.id === saleItemId);
              if (!item) throw new Error(`Baris ${saleItemId} tidak ditemukan pada penjualan ${sale.id}.`);
              if (requested.quantity > item.returnableQuantity) {
                throw new Error(`Jumlah retur ${item.productName} melebihi sisa ${item.returnableQuantity} pada penjualan ${sale.id}.`);
              }
              if (item.requiresSerials && (
                requested.serialNumbers.length !== requested.quantity ||
                requested.serialNumbers.some((serial) => !item.returnableSerialNumbers.includes(serial)) ||
                new Set(requested.serialNumbers).size !== requested.serialNumbers.length
              )) {
                throw new Error(`Nomor seri untuk ${item.productName} pada penjualan ${sale.id} tidak sesuai.`);
              }
              if (!item.requiresSerials && requested.serialNumbers.length) {
                throw new Error(`${item.productName} pada penjualan ${sale.id} tidak menerima nomor seri.`);
              }
              estimatedRefund += Number(item.unitPrice) * requested.quantity;
              items.push({
                saleItemId,
                quantity: requested.quantity,
                restock: requested.restock,
                ...(item.requiresSerials ? { serialNumbers: requested.serialNumbers } : {}),
              });
            }
            return {
              saleId: sale.id,
              estimatedRefund,
              idempotencyKey: crypto.randomUUID(),
              sourceRows: group.sourceRows,
              request: {
                reason: group.reason,
                ...(group.method === 'original' ? {} : { refundPaymentMethod: group.method }),
                items,
              },
            };
          });
          this.preparedReturns.set(prepared);
          this.successMessage.set(`${prepared.length} transaksi tervalidasi. Tinjau ringkasan sebelum mengirim refund.`);
        } catch (error: unknown) {
          this.errorMessage.set(error instanceof Error ? error.message : 'Validasi transaksi retur gagal.');
        } finally {
          this.preparingReturns.set(false);
        }
      },
      error: (error: unknown) => {
        this.preparingReturns.set(false);
        this.fail(error, 'Transaksi untuk impor retur gagal dimuat. Tidak ada refund yang dikirim.');
      },
    });
  }

  protected submitPreparedReturns(): void {
    const prepared = this.preparedReturns();
    if (!prepared.length || this.importingReturns()) return;
    this.importingReturns.set(true);
    const bySaleId = new Map(prepared.map((item) => [item.saleId, item]));
    const rows: SpreadsheetRecord[] = prepared.map((item) => ({ saleId: item.saleId }));
    importSpreadsheetRows(rows, (row) => {
      const saleId = String(row['saleId']);
      const item = bySaleId.get(saleId);
      if (!item) throw new Error(`Draft retur untuk penjualan ${saleId} tidak ditemukan.`);
      return this.api.create(saleId, item.request, item.idempotencyKey);
    }, { sourceRows: prepared.map((item) => item.sourceRows) }).subscribe({
      next: (result) => {
        this.importingReturns.set(false);
        this.loadReturns();
        if (result.failed) {
          this.errorMessage.set(`${result.created} retur berhasil, ${result.failed} gagal. Baris gagal: ${result.failedRows.join(', ')}. ${result.failures.slice(0, 3).join(' ')}`);
        } else {
          this.preparedReturns.set([]);
          this.successMessage.set(`${result.created} retur berhasil diproses.`);
        }
      },
      error: (error: unknown) => {
        this.importingReturns.set(false);
        this.errorMessage.set(error instanceof Error
          ? error.message
          : apiErrorMessage(error, 'Impor retur tidak dapat diselesaikan. Periksa riwayat impor sebelum mencoba lagi.'));
      },
    });
  }

  protected cancelPreparedReturns(): void {
    this.preparedReturns.set([]);
    this.successMessage.set('');
  }

  private loadSale(saleId: string, clearMessages: boolean): void {
    this.loadingSale.set(true);
    if (clearMessages) {
      this.errorMessage.set('');
      this.successMessage.set('');
    }
    this.api.getReturnableSale(saleId).subscribe({
      next: (sale) => {
        this.sale.set(sale);
        this.quantities.set({});
        this.restock.set({});
        this.serials.set({});
        this.reason.set('');
        this.refundMethod.set('original');
        this.idempotencyKey = '';
        this.loadingSale.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Transaksi tidak dapat dimuat.'),
    });
  }

  protected quantityFor(itemId: string): number {
    return this.quantities()[itemId] ?? 0;
  }

  protected updateQuantity(itemId: string, value: number | null): void {
    this.quantities.update((current) => ({ ...current, [itemId]: Number(value ?? 0) }));
  }

  protected restockFor(itemId: string): boolean {
    return this.restock()[itemId] ?? false;
  }

  protected updateRestock(itemId: string, value: boolean): void {
    this.restock.update((current) => ({ ...current, [itemId]: value }));
  }

  protected serialsFor(itemId: string): string {
    return this.serials()[itemId] ?? '';
  }

  protected updateSerials(itemId: string, value: string): void {
    this.serials.update((current) => ({ ...current, [itemId]: value }));
  }

  protected updateReason(value: string): void {
    this.reason.set(value);
  }

  protected updateRefundMethod(value: 'original' | 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'store_credit'): void {
    this.refundMethod.set(value);
  }

  protected setExchangeMode(enabled: boolean): void {
    this.exchangeMode.set(enabled);
    if (enabled && !this.products().length) this.searchReplacementProducts();
  }

  protected updateProductSearch(value: string): void {
    this.productSearch.set(value);
  }

  protected updateReplacementProduct(value: string): void {
    this.replacementProductId.set(value);
  }

  protected updateReplacementPaymentMethod(value: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc'): void {
    this.replacementPaymentMethod.set(value);
  }

  protected updateReplacementAmountPaid(value: string | number | null): void {
    this.replacementAmountPaid.set(String(value ?? '0'));
  }

  protected searchReplacementProducts(): void {
    this.loadingProducts.set(true);
    this.posApi.getProducts({ page: 1, limit: 50, search: this.productSearch() }).subscribe({
      next: (result) => {
        this.products.set(result.data.filter((product) => product.active));
        this.loadingProducts.set(false);
      },
      error: (error: unknown) => {
        this.loadingProducts.set(false);
        this.fail(error, 'Katalog produk pengganti gagal dimuat.');
      },
    });
  }

  protected addReplacementProduct(): void {
    const product = this.products().find((item) => item.id === this.replacementProductId());
    if (!product) {
      this.errorMessage.set('Pilih produk pengganti yang tersedia.');
      return;
    }
    this.replacementItems.update((items) => {
      const current = items.find((item) => item.product.id === product.id);
      return current
        ? items.map((item) => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item)
        : [...items, { product, quantity: 1 }];
    });
    this.replacementProductId.set('');
    this.errorMessage.set('');
  }

  protected updateReplacementQuantity(productId: string, value: number | null): void {
    const quantity = Number(value ?? 0);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100000) {
      this.errorMessage.set('Jumlah produk pengganti harus berupa bilangan bulat positif.');
      return;
    }
    this.replacementItems.update((items) =>
      items.map((item) => item.product.id === productId ? { ...item, quantity } : item),
    );
    this.errorMessage.set('');
  }

  protected removeReplacementProduct(productId: string): void {
    this.replacementItems.update((items) => items.filter((item) => item.product.id !== productId));
  }

  protected lineSummary(saleReturn: SalesReturn): string {
    return saleReturn.lines.map((line) => `${line.productName} × ${line.quantity}`).join(', ');
  }

  protected submitReturn(): void {
    const sale = this.sale();
    if (!sale) return;
    const reason = this.reason().trim();
    if (reason.length < 3) {
      this.errorMessage.set('Masukkan alasan retur minimal 3 karakter.');
      return;
    }
    const items: SalesReturnRequest['items'] = [];
    for (const item of sale.items) {
      const quantity = this.quantityFor(item.id);
      if (!quantity) continue;
      if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > item.returnableQuantity) {
        this.errorMessage.set(`Jumlah retur ${item.productName} tidak valid.`);
        return;
      }
      const serialNumbers = this.serialsFor(item.id)
        .split(/[\n,;]+/)
        .map((serial) => serial.trim())
        .filter(Boolean);
      if (item.requiresSerials && (
        serialNumbers.length !== quantity ||
        serialNumbers.some((serial) => !item.returnableSerialNumbers.includes(serial)) ||
        new Set(serialNumbers).size !== serialNumbers.length
      )) {
        this.errorMessage.set(`Pilih ${quantity} nomor seri yang tersedia untuk ${item.productName}.`);
        return;
      }
      items.push({
        saleItemId: item.id,
        quantity,
        restock: this.restockFor(item.id),
        ...(item.requiresSerials ? { serialNumbers } : {}),
      });
    }
    if (!items.length) {
      this.errorMessage.set('Masukkan jumlah untuk minimal satu barang.');
      return;
    }
    const refundPaymentMethod = this.refundMethod();
    const input: SalesReturnRequest = {
      reason,
      ...(refundPaymentMethod === 'original' ? {} : { refundPaymentMethod }),
      items,
    };
    if (!this.idempotencyKey) this.idempotencyKey = crypto.randomUUID();
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    if (this.exchangeMode()) {
      const replacementItems = this.replacementItems();
      if (!sale.customerId) {
        this.saving.set(false);
        this.errorMessage.set('Pertukaran memerlukan pelanggan terdaftar untuk menerima store credit.');
        return;
      }
      if (!replacementItems.length) {
        this.saving.set(false);
        this.errorMessage.set('Tambahkan minimal satu produk pengganti.');
        return;
      }
      const exchangeInput: SalesExchangeRequest = {
        return: { reason, items },
        replacement: {
          items: replacementItems.map(({ product, quantity }) => ({ productId: product.id, quantity })),
          amountPaid: this.replacementAmountPaid(),
          paymentMethod: this.replacementPaymentMethod(),
        },
      };
      this.api.createExchange(sale.id, exchangeInput, this.idempotencyKey).subscribe({
        next: (result) => {
          this.saving.set(false);
          this.idempotencyKey = '';
          this.successMessage.set(
            `Pertukaran berhasil. Refund ${this.formatMoney(result.refundAmount)}, store credit terpakai ${this.formatMoney(result.storeCreditUsed)}. Penjualan pengganti ${result.replacementSaleId}.`,
          );
          this.replacementItems.set([]);
          this.loadSale(sale.id, false);
          this.loadReturns();
        },
        error: (error: unknown) => this.fail(error, 'Pertukaran gagal diproses; retur dan penjualan pengganti dibatalkan bersama.'),
      });
      return;
    }
    this.api.create(sale.id, input, this.idempotencyKey).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.idempotencyKey = '';
        this.successMessage.set(`Retur berhasil dicatat. Refund ${this.formatMoney(result.refundAmount)}.`);
        this.loadSale(sale.id, false);
        this.loadReturns();
      },
      error: (error: unknown) => this.fail(error, 'Retur gagal diproses.'),
    });
  }

  protected pageCount(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  protected setPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.page.set(page);
    this.loadReturns();
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected dismissError(): void {
    this.errorMessage.set('');
  }

  protected dismissSuccess(): void {
    this.successMessage.set('');
  }

  private loadReturns(): void {
    this.loadingReturns.set(true);
    this.api.list({ page: this.page(), limit: this.pageSize }).subscribe({
      next: (result) => {
        this.returns.set(result.data);
        this.total.set(result.pagination.total);
        this.loadingReturns.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Riwayat retur gagal dimuat.'),
    });
  }

  private loadRequests(): void {
    this.loadingRequests.set(true);
    this.api.listCustomerRequests({ page: 1, limit: 50 }).subscribe({
      next: (result) => {
        this.returnRequests.set(result.data);
        this.loadingRequests.set(false);
      },
      error: (error: unknown) => {
        this.loadingRequests.set(false);
        this.fail(error, 'Pengajuan retur pelanggan gagal dimuat.');
      },
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loadingSale.set(false);
    this.loadingReturns.set(false);
    this.saving.set(false);
  }
}

function isRefundMethod(value: string): value is 'original' | 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'store_credit' {
  return ['original', 'cash', 'bank_transfer', 'card', 'qris', 'edc', 'store_credit'].includes(value);
}
