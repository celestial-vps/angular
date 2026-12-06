import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { SalesReturnApiService } from '../../../../core/data-access/sales-return-api.service';
import {
  ReturnableSale,
  SalesReturn,
  SalesReturnRequest,
} from '../../domain/models/sales-return.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiButton, UiFormField, UiPagination],
  selector: 'app-sales-returns-page',
  styleUrl: './sales-returns-page.scss',
  templateUrl: './sales-returns-page.html',
})
export class SalesReturnsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(SalesReturnApiService);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;
  protected readonly saleIdInput = signal('');
  protected readonly sale = signal<ReturnableSale | null>(null);
  protected readonly quantities = signal<Record<string, number>>({});
  protected readonly restock = signal<Record<string, boolean>>({});
  protected readonly serials = signal<Record<string, string>>({});
  protected readonly reason = signal('');
  protected readonly refundMethod = signal<'original' | 'cash' | 'bank_transfer' | 'card'>('original');
  protected readonly returns = signal<SalesReturn[]>([]);
  protected readonly page = signal(1);
  protected readonly pageSize = 10;
  protected readonly total = signal(0);
  protected readonly loadingSale = signal(false);
  protected readonly loadingReturns = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  private idempotencyKey = '';

  ngOnInit(): void {
    this.loadReturns();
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

  protected updateRefundMethod(value: 'original' | 'cash' | 'bank_transfer' | 'card'): void {
    this.refundMethod.set(value);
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

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.loadingSale.set(false);
    this.loadingReturns.set(false);
    this.saving.set(false);
  }
}
