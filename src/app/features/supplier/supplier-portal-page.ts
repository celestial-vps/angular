import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { SupplierPortalApiService } from '../../core/data-access/supplier-portal-api.service';
import {
  SupplierPurchaseOrder,
  SupplierPurchaseOrderResponse,
} from '../../shared/models/supplier-portal.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';
import { formatMoney } from '../../shared/utils/format-money';

interface SupplierResponseDraft {
  status: 'accepted' | 'rejected';
  expectedArrivalDate: string;
  asnNumber: string;
  note: string;
  quantities: Record<string, string>;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule],
  selector: 'app-supplier-portal-page',
  styleUrl: './supplier-portal-page.scss',
  templateUrl: './supplier-portal-page.html',
})
export class SupplierPortalPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(SupplierPortalApiService);
  protected readonly formatMoney = formatMoney;
  protected readonly orders = signal<SupplierPurchaseOrder[]>([]);
  protected readonly drafts = signal<Record<string, SupplierResponseDraft>>({});
  protected readonly loading = signal(false);
  protected readonly savingId = signal('');
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  private readonly pageSize = 20;

  ngOnInit(): void {
    this.load();
  }

  protected draftFor(orderId: string): SupplierResponseDraft {
    return this.drafts()[orderId] ?? {
      status: 'accepted',
      expectedArrivalDate: '',
      asnNumber: '',
      note: '',
      quantities: {},
    };
  }

  protected asnQuantityFor(order: SupplierPurchaseOrder, lineId: string): string {
    return order.supplierResponse?.asnItems.find((item) => item.purchaseOrderLineId === lineId)?.quantity ?? '—';
  }

  protected updateDraft(orderId: string, patch: Partial<SupplierResponseDraft>): void {
    this.drafts.update((current) => ({
      ...current,
      [orderId]: { ...this.draftFor(orderId), ...patch },
    }));
  }

  protected updateAsnQuantity(orderId: string, lineId: string, value: string | number | null): void {
    const draft = this.draftFor(orderId);
    this.updateDraft(orderId, {
      quantities: { ...draft.quantities, [lineId]: String(value ?? '') },
    });
  }

  protected setResponseStatus(orderId: string, status: 'accepted' | 'rejected'): void {
    this.updateDraft(orderId, { status });
  }

  protected submitResponse(order: SupplierPurchaseOrder): void {
    if (this.savingId()) return;
    const draft = this.draftFor(order.id);
    const note = draft.note.trim();
    if (draft.status === 'rejected' && note.length < 3) {
      this.errorMessage.set('Tuliskan alasan penolakan PO minimal 3 karakter.');
      return;
    }

    const asnItems = order.items
      .map((line) => ({
        purchaseOrderLineId: line.id,
        quantity: draft.quantities[line.id]?.trim() ?? '',
      }))
      .filter((line) => line.quantity && Number(line.quantity) > 0);
    if (draft.asnNumber.trim() && !asnItems.length) {
      this.errorMessage.set('ASN harus memuat minimal satu barang dan jumlah pengiriman.');
      return;
    }

    const input: SupplierPurchaseOrderResponse = {
      status: draft.status,
      ...(draft.status === 'accepted' && draft.expectedArrivalDate
        ? { expectedArrivalDate: draft.expectedArrivalDate }
        : {}),
      ...(draft.status === 'accepted' && draft.asnNumber.trim()
        ? { asnNumber: draft.asnNumber.trim(), asnItems }
        : {}),
      ...(note ? { note } : {}),
    };
    this.savingId.set(order.id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.respond(order.id, input, crypto.randomUUID()).subscribe({
      next: () => {
        this.savingId.set('');
        this.successMessage.set(`Respons untuk PO ${order.id} berhasil dikirim.`);
        this.load();
      },
      error: (error: unknown) => {
        this.savingId.set('');
        this.errorMessage.set(apiErrorMessage(error, 'Respons supplier tidak dapat disimpan.'));
      },
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.api.listPurchaseOrders(this.page(), this.pageSize).subscribe({
      next: (result) => {
        this.orders.set(result.data);
        this.total.set(result.pagination.total);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'PO supplier gagal dimuat.'));
      },
    });
  }

  protected changePage(page: number): void {
    const pageCount = Math.max(1, Math.ceil(this.total() / this.pageSize));
    if (page < 1 || page > pageCount || page === this.page()) return;
    this.page.set(page);
    this.load();
  }

  protected pageCount(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void (window.location.href = '/login'),
      error: () => void (window.location.href = '/login'),
    });
  }
}
