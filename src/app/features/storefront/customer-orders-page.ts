import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PosApiService } from '../../core/data-access/pos-api.service';
import { SalesReturnApiService } from '../../core/data-access/sales-return-api.service';
import { ProductWarrantyApiService } from '../../core/data-access/product-warranty-api.service';
import { PosOperationsApiService } from '../../core/data-access/pos-operations-api.service';
import {
  CustomerAccountProfile,
  CustomerAddress,
  CustomerLoyaltyHistory,
  CustomerOrderDraft,
  CustomerOrderSchedule,
  CustomerStoreCreditHistory,
} from '../../shared/models/identity.models';
import { LoyaltyReward, LoyaltyRewardRedemption } from '../../shared/models/pos-operations.models';
import { PageResponse } from '../../shared/models/pagination.models';
import { Sale, SaleReturnSummary } from '../../shared/models/sales.models';
import { CustomerReturnRequestRecord, ReturnableSale, SalesReturnRequest } from '../admin/domain/models/sales-return.models';
import { ProductWarrantyClaim } from '../admin/domain/models/product-warranty.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';
import { StoreReorderHandoffService } from './store-reorder-handoff.service';
import { PublicOrderTrackingApiService } from '../../core/data-access/public-order-tracking-api.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, RouterLink],
  selector: 'app-customer-orders-page',
  styleUrl: './storefront.scss',
  templateUrl: './customer-orders-page.html',
})
export class CustomerOrdersPage implements OnInit {
  private readonly api = inject(PosApiService);
  private readonly returnsApi = inject(SalesReturnApiService);
  private readonly warrantyApi = inject(ProductWarrantyApiService);
  private readonly loyaltyApi = inject(PosOperationsApiService);
  private readonly router = inject(Router);
  private readonly reorderHandoff = inject(StoreReorderHandoffService);
  private readonly trackingApi = inject(PublicOrderTrackingApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly profile = signal<CustomerAccountProfile | null>(null);
  protected readonly addresses = signal<CustomerAddress[]>([]);
  protected readonly addressDraft = signal({ label: 'Rumah', recipientName: '', phone: '', address: '', city: '', province: '', postalCode: '', notes: '', isDefault: false });
  protected readonly savingAddress = signal(false);
  protected readonly editingAddressId = signal<string | null>(null);
  protected readonly storeCreditHistory = signal<CustomerStoreCreditHistory | null>(null);
  protected readonly loyaltyHistory = signal<CustomerLoyaltyHistory | null>(null);
  protected readonly orderSchedules = signal<CustomerOrderSchedule[]>([]);
  protected readonly orderDrafts = signal<CustomerOrderDraft[]>([]);
  protected readonly loyaltyRewards = signal<LoyaltyReward[]>([]);
  protected readonly rewardRedemptions = signal<LoyaltyRewardRedemption[]>([]);
  protected readonly rewardIdempotencyKeys = signal<Record<string, string>>({});
  protected readonly redeemingRewardId = signal<string | null>(null);
  protected readonly scheduleTarget = signal<Sale | null>(null);
  protected readonly scheduleName = signal('');
  protected readonly scheduleFrequency = signal<CustomerOrderSchedule['frequency']>('monthly');
  protected readonly scheduleInterval = signal(1);
  protected readonly savingSchedule = signal(false);
  protected readonly orders = signal<Sale[]>([]);
  protected readonly publicTrackingLinks = signal<Record<string, string>>({});
  protected readonly returns = signal<SaleReturnSummary[]>([]);
  protected readonly returnRequests = signal<CustomerReturnRequestRecord[]>([]);
  protected readonly warrantyClaims = signal<ProductWarrantyClaim[]>([]);
  protected readonly returnableSale = signal<ReturnableSale | null>(null);
  protected readonly returnReason = signal('');
  protected readonly returnQuantities = signal<Record<string, number>>({});
  protected readonly returnRestock = signal<Record<string, boolean>>({});
  protected readonly returnSerials = signal<Record<string, string>>({});
  protected readonly submittingReturnRequest = signal(false);
  protected readonly returnRequestIdempotencyKey = signal('');
  protected readonly warrantyTarget = signal<{ saleId: string; saleItemId: string; maxQuantity: number } | null>(null);
  protected readonly warrantyQuantity = signal(1);
  protected readonly warrantyIssue = signal('');
  protected readonly warrantyIdempotencyKey = signal('');
  protected readonly submittingWarrantyClaim = signal(false);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');

  protected createTrackingLink(sale: Sale): void {
    this.trackingApi.createLink(sale.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ url }) => this.publicTrackingLinks.update((links) => ({ ...links, [sale.id]: url })),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Tautan pelacakan tidak dapat dibuat.')),
    });
  }

  ngOnInit(): void {
    this.api.getMyCustomerProfile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (profile) => this.profile.set(profile),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Profil pelanggan tidak dapat dimuat.')),
    });
    this.loadAddresses();
    this.api.getMyStoreCreditHistory().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (history) => this.storeCreditHistory.set(history),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Riwayat store credit tidak dapat dimuat.')),
    });
    this.api.getMyLoyaltyHistory().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (history) => this.loyaltyHistory.set(history),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Riwayat loyalty tidak dapat dimuat.')),
    });
    this.refreshLoyaltyRewards();
    this.refreshOrderSchedules();
    this.refreshOrderDrafts();
    this.refreshOrders();
    this.api.getMySalesReturns().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => this.returns.set(page.data),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Riwayat retur tidak dapat dimuat.')),
    });
    this.returnsApi.getMyCustomerRequests().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => this.returnRequests.set(page.data),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Pengajuan retur tidak dapat dimuat.')),
    });
    this.warrantyApi.getMine().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => this.warrantyClaims.set(page.data),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Riwayat klaim garansi tidak dapat dimuat.')),
    });
  }

  protected updateAddressDraft(
    key: 'label' | 'recipientName' | 'phone' | 'address' | 'city' | 'province' | 'postalCode' | 'notes' | 'isDefault',
    value: string | boolean,
  ): void {
    this.addressDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected addAddress(): void {
    if (this.savingAddress()) return;
    const draft = this.addressDraft();
    if (!draft.label.trim() || !draft.recipientName.trim() || !draft.phone.trim() ||
        !draft.address.trim() || !draft.city.trim()) return;
    this.savingAddress.set(true);
    const request = {
      ...draft,
      label: draft.label.trim(), recipientName: draft.recipientName.trim(), phone: draft.phone.trim(),
      address: draft.address.trim(), city: draft.city.trim(), province: draft.province.trim() || null,
      postalCode: draft.postalCode.trim() || null, notes: draft.notes.trim() || null,
    };
    const editingId = this.editingAddressId();
    const save = editingId
      ? this.api.updateMyAddress(editingId, request)
      : this.api.createMyAddress(request);
    save.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.savingAddress.set(false);
        this.editingAddressId.set(null);
        this.addressDraft.set({ label: 'Rumah', recipientName: '', phone: '', address: '', city: '', province: '', postalCode: '', notes: '', isDefault: false });
        this.loadAddresses();
      },
      error: (error: unknown) => {
        this.savingAddress.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Alamat gagal disimpan.'));
      },
    });
  }

  protected editAddress(address: CustomerAddress): void {
    this.editingAddressId.set(address.id);
    this.addressDraft.set({
      label: address.label, recipientName: address.recipientName, phone: address.phone,
      address: address.address, city: address.city, province: address.province ?? '',
      postalCode: address.postalCode ?? '', notes: address.notes ?? '', isDefault: address.isDefault,
    });
  }

  protected cancelAddressEdit(): void {
    this.editingAddressId.set(null);
    this.addressDraft.set({ label: 'Rumah', recipientName: '', phone: '', address: '', city: '', province: '', postalCode: '', notes: '', isDefault: false });
  }

  protected setAddressDefault(address: CustomerAddress): void {
    this.api.updateMyAddress(address.id, { isDefault: true }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.loadAddresses(),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Alamat utama gagal diubah.')),
    });
  }

  protected deleteAddress(address: CustomerAddress): void {
    this.api.deleteMyAddress(address.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.loadAddresses(),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Alamat gagal dihapus.')),
    });
  }

  private loadAddresses(): void {
    this.api.getMyAddresses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (addresses) => this.addresses.set(addresses),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Buku alamat tidak dapat dimuat.')),
    });
  }

  protected warrantyClaimsForSale(saleId: string): ProductWarrantyClaim[] {
    return this.warrantyClaims().filter((claim) => claim.saleId === saleId);
  }

  protected redeemReward(reward: LoyaltyReward): void {
    if (this.redeemingRewardId()) return;
    const idempotencyKey = this.rewardIdempotencyKeys()[reward.id] ?? crypto.randomUUID();
    this.rewardIdempotencyKeys.update((keys) => ({ ...keys, [reward.id]: idempotencyKey }));
    this.redeemingRewardId.set(reward.id);
    this.loyaltyApi.redeemLoyaltyReward(reward.id, idempotencyKey)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.redeemingRewardId.set(null);
          this.rewardIdempotencyKeys.update((keys) => {
            const next = { ...keys };
            delete next[reward.id];
            return next;
          });
          this.refreshLoyaltyRewards();
          this.api.getMyCustomerProfile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (profile) => this.profile.set(profile),
            error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Saldo poin tidak dapat diperbarui.')),
          });
        },
        error: (error: unknown) => {
          this.redeemingRewardId.set(null);
          this.errorMessage.set(apiErrorMessage(error, 'Reward tidak dapat ditukar.'));
        },
      });
  }

  private refreshLoyaltyRewards(): void {
    this.loyaltyApi.getLoyaltyRewards(1, 100).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => this.loyaltyRewards.set(page.data),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Katalog reward tidak dapat dimuat.')),
    });
    this.loyaltyApi.getMyLoyaltyRedemptions(1, 100).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => this.rewardRedemptions.set(page.data),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Riwayat penukaran reward tidak dapat dimuat.')),
    });
  }

  protected warrantyAvailable(sale: Sale, warrantyDays: number): boolean {
    return sale.status === 'done' && warrantyDays > 0 &&
      Date.now() <= new Date(sale.createdAt).getTime() + warrantyDays * 86400000;
  }

  protected startWarrantyClaim(sale: Sale, saleItemId: string | undefined, quantity: number): void {
    if (!saleItemId) {
      this.errorMessage.set('ID item transaksi tidak tersedia untuk pengajuan garansi.');
      return;
    }
    this.warrantyTarget.set({ saleId: sale.id, saleItemId, maxQuantity: quantity });
    this.warrantyQuantity.set(1);
    this.warrantyIssue.set('');
    this.warrantyIdempotencyKey.set('');
    this.errorMessage.set('');
  }

  protected updateWarrantyIssue(value: string): void {
    this.warrantyIssue.set(value);
    this.warrantyIdempotencyKey.set('');
  }

  protected submitWarrantyClaim(): void {
    const target = this.warrantyTarget();
    const issueDescription = this.warrantyIssue().trim();
    const quantity = this.warrantyQuantity();
    if (!target || issueDescription.length < 3 || !Number.isSafeInteger(quantity) ||
        quantity < 1 || quantity > target.maxQuantity) {
      this.errorMessage.set('Pilih jumlah unit yang valid dan jelaskan masalah minimal 3 karakter.');
      return;
    }
    if (!this.warrantyIdempotencyKey()) this.warrantyIdempotencyKey.set(crypto.randomUUID());
    this.submittingWarrantyClaim.set(true);
    this.errorMessage.set('');
    this.warrantyApi.createMine({
      saleId: target.saleId,
      saleItemId: target.saleItemId,
      quantity,
      issueDescription,
    }, this.warrantyIdempotencyKey()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (claim) => {
        this.warrantyClaims.update((current) => [claim, ...current]);
        this.warrantyTarget.set(null);
        this.warrantyIdempotencyKey.set('');
        this.submittingWarrantyClaim.set(false);
      },
      error: (error: unknown) => {
        this.submittingWarrantyClaim.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Pengajuan garansi tidak dapat dikirim.'));
      },
    });
  }

  protected cancelWarrantyClaim(): void {
    this.warrantyTarget.set(null);
  }

  protected requestReturn(sale: Sale): void {
    this.errorMessage.set('');
    this.returnsApi.getCustomerReturnableSale(sale.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (returnableSale) => {
        this.returnableSale.set(returnableSale);
        this.returnReason.set('');
        this.returnRequestIdempotencyKey.set('');
        this.returnQuantities.set({});
        this.returnRestock.set({});
        this.returnSerials.set({});
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Detail transaksi retur tidak dapat dimuat.')),
    });
  }

  protected quantityForReturn(itemId: string): number {
    return this.returnQuantities()[itemId] ?? 0;
  }

  protected updateReturnQuantity(itemId: string, value: number | null): void {
    this.returnRequestIdempotencyKey.set('');
    this.returnQuantities.update((current) => ({ ...current, [itemId]: Number(value ?? 0) }));
  }

  protected updateReturnReason(value: string): void {
    this.returnRequestIdempotencyKey.set('');
    this.returnReason.set(value);
  }

  protected restockForReturn(itemId: string): boolean {
    return this.returnRestock()[itemId] ?? false;
  }

  protected updateReturnRestock(itemId: string, value: boolean): void {
    this.returnRequestIdempotencyKey.set('');
    this.returnRestock.update((current) => ({ ...current, [itemId]: value }));
  }

  protected serialsForReturn(itemId: string): string {
    return this.returnSerials()[itemId] ?? '';
  }

  protected updateReturnSerials(itemId: string, value: string): void {
    this.returnRequestIdempotencyKey.set('');
    this.returnSerials.update((current) => ({ ...current, [itemId]: value }));
  }

  protected submitReturnRequest(): void {
    const sale = this.returnableSale();
    const reason = this.returnReason().trim();
    if (!sale || reason.length < 3) {
      this.errorMessage.set('Pilih barang retur dan isi alasan minimal 3 karakter.');
      return;
    }
    const items: SalesReturnRequest['items'] = [];
    for (const item of sale.items) {
      const quantity = this.quantityForReturn(item.id);
      if (!quantity) continue;
      if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > item.returnableQuantity) {
        this.errorMessage.set(`Jumlah retur ${item.productName} tidak valid.`);
        return;
      }
      const serialNumbers = this.serialsForReturn(item.id).split(/[\n,;]+/).map((value) => value.trim()).filter(Boolean);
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
        restock: this.restockForReturn(item.id),
        ...(item.requiresSerials ? { serialNumbers } : {}),
      });
    }
    if (!items.length) {
      this.errorMessage.set('Masukkan jumlah untuk minimal satu barang.');
      return;
    }
    const payload: SalesReturnRequest = { reason, items };
    this.submittingReturnRequest.set(true);
    this.errorMessage.set('');
    if (!this.returnRequestIdempotencyKey()) this.returnRequestIdempotencyKey.set(crypto.randomUUID());
    this.returnsApi.createCustomerRequest(sale.id, payload, this.returnRequestIdempotencyKey())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (request) => {
          this.returnRequests.update((current) => [request, ...current]);
          this.returnableSale.set(null);
          this.returnRequestIdempotencyKey.set('');
          this.submittingReturnRequest.set(false);
        },
        error: (error: unknown) => {
          this.submittingReturnRequest.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Pengajuan retur tidak dapat dikirim.'));
        },
      });
  }

  protected cancelReturnRequest(): void {
    this.returnableSale.set(null);
  }

  protected repeatOrder(sale: Sale): void {
    if (sale.status !== 'done') {
      this.errorMessage.set('Hanya transaksi yang sudah lunas dapat dipesan kembali.');
      return;
    }
    const lines = sale.items.flatMap((item) =>
      item.productId && Number.isSafeInteger(item.quantity) && item.quantity > 0
        ? [{ productId: item.productId, quantity: item.quantity }]
        : [],
    );
    this.openStorefrontWithItems(lines);
  }

  protected startOrderSchedule(sale: Sale): void {
    if (sale.status !== 'done' || !sale.items.some((item) => item.productId)) {
      this.errorMessage.set('Jadwal hanya dapat dibuat dari transaksi lunas yang memiliki produk aktif.');
      return;
    }
    this.scheduleTarget.set(sale);
    this.scheduleName.set(`Pesanan rutin ${new Date(sale.createdAt).toLocaleDateString('id-ID')}`);
    this.scheduleFrequency.set('monthly');
    this.scheduleInterval.set(1);
  }

  protected saveOrderSchedule(): void {
    const sale = this.scheduleTarget();
    const name = this.scheduleName().trim();
    const intervalCount = this.scheduleInterval();
    if (!sale || name.length < 2 || !Number.isSafeInteger(intervalCount) || intervalCount < 1 || intervalCount > 12) {
      this.errorMessage.set('Isi nama jadwal dan interval antara 1 sampai 12.');
      return;
    }
    this.savingSchedule.set(true);
    this.errorMessage.set('');
    this.api.createMyOrderSchedule({
      saleId: sale.id,
      name,
      frequency: this.scheduleFrequency(),
      intervalCount,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (schedule) => {
        this.orderSchedules.update((current) => [schedule, ...current]);
        this.scheduleTarget.set(null);
        this.savingSchedule.set(false);
      },
      error: (error: unknown) => {
        this.savingSchedule.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Jadwal pesanan tidak dapat dibuat.'));
      },
    });
  }

  protected cancelOrderSchedule(): void {
    this.scheduleTarget.set(null);
  }

  protected repeatScheduledOrder(schedule: CustomerOrderSchedule): void {
    this.openStorefrontWithItems(schedule.items);
  }

  protected reviewOrderDraft(draft: CustomerOrderDraft): void {
    this.api.reviewMyOrderDraft(draft.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (reviewed) => {
        this.orderDrafts.update((current) => current.map((item) => item.id === reviewed.id ? reviewed : item));
        this.openStorefrontWithItems(draft.items);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Draft pesanan tidak dapat dibuka.')),
    });
  }

  protected toggleOrderSchedule(schedule: CustomerOrderSchedule): void {
    this.api.setMyOrderScheduleActive(schedule.id, !schedule.active)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => this.orderSchedules.update((current) =>
          current.map((item) => item.id === updated.id ? updated : item),
        ),
        error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Status jadwal tidak dapat diperbarui.')),
      });
  }

  private openStorefrontWithItems(lines: Array<{ productId: string; quantity: number }>): void {
    if (!this.reorderHandoff.prepare(lines)) {
      this.errorMessage.set('Produk transaksi ini tidak dapat dimasukkan kembali ke keranjang.');
      return;
    }
    this.errorMessage.set('');
    void this.router.navigateByUrl('/shop').then((navigated) => {
      if (!navigated) {
        this.reorderHandoff.clear();
        this.errorMessage.set('Toko tidak dapat dibuka. Silakan coba lagi.');
      }
    }, () => {
      this.reorderHandoff.clear();
      this.errorMessage.set('Toko tidak dapat dibuka. Silakan coba lagi.');
    });
  }

  private refreshOrderSchedules(): void {
    this.api.getMyOrderSchedules().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (schedules) => this.orderSchedules.set(schedules),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Jadwal pesanan tidak dapat dimuat.')),
    });
  }

  private refreshOrderDrafts(): void {
    this.api.getMyOrderDrafts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (drafts) => this.orderDrafts.set(drafts),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Draft pesanan tidak dapat dimuat.')),
    });
  }

  protected refreshOrders(): void {
    this.loading.set(true);
    this.api.getMySales().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page: PageResponse<Sale>) => {
        this.orders.set(page.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Riwayat pesanan tidak dapat dimuat.'));
        this.loading.set(false);
      },
    });
  }

  protected printReceipt(sale: Sale): void {
    const receipt = [
      'KASIR POS',
      `Pesanan: ${sale.id}`,
      `Tanggal: ${new Date(sale.createdAt).toLocaleString('id-ID')}`,
      `Status: ${sale.status}`,
      '',
      ...sale.items.map((item) => `${item.quantity} x ${item.name}  ${this.formatMoney(item.lineTotal)}`),
      '',
      `Total: ${this.formatMoney(sale.total)}`,
      ...(Number(sale.giftCardAmount ?? 0) > 0 ? [`Gift card: ${this.formatMoney(sale.giftCardAmount ?? 0)}`] : []),
      ...(Number(sale.storeCreditAmount ?? 0) > 0 ? [`Store credit: ${this.formatMoney(sale.storeCreditAmount ?? 0)}`] : []),
      `Pembayaran: ${sale.paymentReference || sale.paymentMethod || '-'}`,
    ].join('\n');
    const printWindow = window.open('', '_blank', 'width=420,height=640');
    if (!printWindow) {
      this.errorMessage.set('Jendela cetak diblokir browser. Izinkan pop-up lalu coba lagi.');
      return;
    }
    printWindow.opener = null;
    printWindow.document.write(`<pre style="font:14px monospace;white-space:pre-wrap">${this.escapeHtml(receipt)}</pre>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  protected formatMoney(value: number | string): string {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(Number(value));
  }

  protected storeCreditTransactionLabel(type: CustomerStoreCreditHistory['transactions'][number]['transactionType']): string {
    if (type === 'credit') return 'Store credit ditambahkan';
    if (type === 'reverse') return 'Saldo dikembalikan';
    return 'Digunakan untuk pembayaran';
  }

  protected loyaltyTransactionLabel(type: CustomerLoyaltyHistory['transactions'][number]['transactionType']): string {
    if (type === 'earn') return 'Poin diperoleh';
    if (type === 'expire') return 'Poin kedaluwarsa';
    if (type === 'reverse') return 'Poin dikembalikan';
    return 'Poin ditukar';
  }

  protected statusLabel(status: Sale['status']): string {
    if (status === 'done') return 'Lunas';
    if (status === 'failed') return 'Gagal';
    if (status === 'voided') return 'Dibatalkan';
    return 'Menunggu pembayaran';
  }

  protected warrantyStatusLabel(status: ProductWarrantyClaim['status']): string {
    return ({
      submitted: 'Diajukan',
      inspection: 'Pemeriksaan',
      repairing: 'Dalam perbaikan',
      ready: 'Siap diambil',
      completed: 'Selesai',
      rejected: 'Ditolak',
    })[status];
  }

  protected returnsForSale(saleId: string): SaleReturnSummary[] {
    return this.returns().filter((saleReturn) => saleReturn.saleId === saleId);
  }

  protected returnRequestsForSale(saleId: string): CustomerReturnRequestRecord[] {
    return this.returnRequests().filter((request) => request.saleId === saleId);
  }

  protected hasPendingReturnRequest(saleId: string): boolean {
    return this.returnRequests().some((request) => request.saleId === saleId && request.status === 'pending');
  }

  protected returnRequestStatusLabel(status: CustomerReturnRequestRecord['status']): string {
    if (status === 'approved') return 'Disetujui';
    if (status === 'rejected') return 'Ditolak';
    return 'Menunggu peninjauan';
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[character] ?? character);
  }
}
