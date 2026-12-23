import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryWorkflowApiService } from '../../../../core/data-access/inventory-workflow-api.service';
import {
  CarrierQuoteItem, CarrierRate, CarrierShipmentPayload, CarrierTracking, StoreShippingApiService,
} from '../../../../core/data-access/store-shipping-api.service';
import { FulfillmentOrder } from '../../domain/models/inventory-workflow.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

type LocalShipment = NonNullable<FulfillmentOrder['shipments']>[number];
/** A local fulfillment shipment with the order it belongs to. */
export interface ShipmentRow { order: FulfillmentOrder; shipment: LocalShipment }

const POSTAL_CODE = /^\d{5,10}$/;
const emptyItem = (): CarrierQuoteItem => ({ name: '', value: 0, quantity: 1, weightGrams: 1000 });

/** Shipments that are shipped locally and not yet booked with a courier, and the ones already booked. */
export function splitShipments(orders: FulfillmentOrder[]): { unbooked: ShipmentRow[]; booked: ShipmentRow[] } {
  const rows = orders.flatMap((order) => (order.shipments ?? []).map((shipment) => ({ order, shipment })));
  return {
    unbooked: rows.filter(({ shipment }) => shipment.status === 'shipped' && !shipment.carrierProvider),
    booked: rows.filter(({ shipment }) => Boolean(shipment.carrierProvider && shipment.providerShipmentId)),
  };
}

interface BookingDraft {
  key: string;
  contactName: string;
  contactPhone: string;
  address: string;
  postalCode: string;
  courierCompany: string;
  courierType: string;
  deliveryType: 'now' | 'scheduled';
  note: string;
  items: Array<{ name: string; value: number; quantity: number; weight: number }>;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, FormsModule, UiAdminShell],
  selector: 'app-carrier-shipments-page',
  template: `
    <app-admin-shell title="Pengiriman via Kurir" eyebrow="PENJUALAN & PENGIRIMAN"
      description="Cek tarif kurir, pesan kurir untuk kiriman yang sudah dikemas, lacak resi, dan batalkan pemesanan kurir."
      [errorMessage]="errorMessage()" [successMessage]="successMessage()"
      (logout)="logout()" (dismissError)="errorMessage.set('')" (dismissSuccess)="successMessage.set('')">

      <section class="admin-section" aria-label="Cek tarif kurir">
        <h2 class="carrier-title">Cek tarif kurir</h2>
        <div class="carrier-grid">
          <label class="carrier-field">Kode pos tujuan
            <input name="quotePostal" inputmode="numeric" maxlength="10" [(ngModel)]="quotePostalCode" placeholder="12345" />
          </label>
          <label class="carrier-field">Kurir (opsional)
            <input name="quoteCouriers" [(ngModel)]="quoteCouriers" placeholder="jne,sicepat,anteraja" />
          </label>
        </div>
        <div class="admin-table-scroll"><table class="admin-table carrier-items">
          <thead><tr><th>BARANG</th><th>NILAI (RP)</th><th>JUMLAH</th><th>BERAT (GRAM)</th><th></th></tr></thead>
          <tbody>
            @for (item of quoteItems(); track $index) {
              <tr>
                <td><input [name]="'itemName' + $index" [ngModel]="item.name" (ngModelChange)="updateItem($index, { name: $event })" aria-label="Nama barang" /></td>
                <td><input type="number" min="0" [name]="'itemValue' + $index" [ngModel]="item.value" (ngModelChange)="updateItem($index, { value: +$event })" aria-label="Nilai barang" /></td>
                <td><input type="number" min="1" [name]="'itemQty' + $index" [ngModel]="item.quantity" (ngModelChange)="updateItem($index, { quantity: +$event })" aria-label="Jumlah" /></td>
                <td><input type="number" min="1" [name]="'itemWeight' + $index" [ngModel]="item.weightGrams" (ngModelChange)="updateItem($index, { weightGrams: +$event })" aria-label="Berat" /></td>
                <td><button class="table-edit-button" type="button" [disabled]="quoteItems().length === 1" (click)="removeItem($index)">Hapus</button></td>
              </tr>
            }
          </tbody>
        </table></div>
        <div class="carrier-actions">
          <button class="table-edit-button" type="button" (click)="addItem()">Tambah barang</button>
          <button class="admin-primary-button" type="button" [disabled]="quoting()" (click)="quote()">{{ quoting() ? 'Menghitung...' : 'Cek tarif' }}</button>
        </div>
        @if (rates().length) {
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>KURIR</th><th>LAYANAN</th><th>ESTIMASI</th><th>TARIF</th><th></th></tr></thead>
            <tbody>
              @for (rate of rates(); track rate.company + rate.type) {
                <tr>
                  <td><strong>{{ rate.courier_name }}</strong></td>
                  <td>{{ rate.courier_service_name }}</td>
                  <td>{{ rate.duration || rate.shipment_duration_range || '-' }}</td>
                  <td>Rp {{ rate.price | number: '1.0-0' }}</td>
                  <td><button class="table-edit-button" type="button" (click)="chooseRate(rate)">Pakai</button></td>
                </tr>
              }
            </tbody>
          </table></div>
          @if (chosenRate(); as rate) { <p class="carrier-note">Kurir terpilih untuk pemesanan: {{ rate.courier_name }} {{ rate.courier_service_name }}.</p> }
        }
      </section>

      <section class="admin-section" aria-label="Kiriman belum dipesan ke kurir">
        <div class="carrier-heading">
          <h2 class="carrier-title">Kiriman siap dipesan ke kurir</h2>
          <button class="table-edit-button" type="button" [disabled]="loading()" (click)="load()">Muat ulang</button>
        </div>
        @if (loading()) { <div class="admin-empty">Memuat kiriman...</div> }
        @else if (!unbooked().length) { <div class="admin-empty">Tidak ada kiriman berstatus dikirim yang belum dipesan ke kurir.</div> }
        @else {
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>PENERIMA</th><th>ALAMAT</th><th>RESI LOKAL</th><th>DIKIRIM</th><th>BARANG</th><th></th></tr></thead>
            <tbody>
              @for (row of unbooked(); track row.shipment.id) {
                <tr>
                  <td>{{ row.order.recipientName || '-' }}</td>
                  <td class="carrier-wrap">{{ row.order.deliveryAddress || '-' }}</td>
                  <td>{{ row.shipment.carrier }} · {{ row.shipment.trackingNumber }}</td>
                  <td>{{ row.shipment.shippedAt | date: 'dd MMM yyyy HH:mm' }}</td>
                  <td>{{ row.shipment.items.length }}</td>
                  <td><button class="table-edit-button" type="button" (click)="startBooking(row)">Pesan kurir</button></td>
                </tr>
                @if (booking()?.key === row.shipment.id) {
                  <tr class="carrier-form-row"><td colspan="6">
                    <div class="carrier-grid">
                      <label class="carrier-field">Nama penerima<input name="bookName" [ngModel]="booking()!.contactName" (ngModelChange)="updateBooking({ contactName: $event })" /></label>
                      <label class="carrier-field">Telepon penerima<input name="bookPhone" [ngModel]="booking()!.contactPhone" (ngModelChange)="updateBooking({ contactPhone: $event })" /></label>
                      <label class="carrier-field carrier-wide">Alamat<input name="bookAddress" [ngModel]="booking()!.address" (ngModelChange)="updateBooking({ address: $event })" /></label>
                      <label class="carrier-field">Kode pos<input name="bookPostal" inputmode="numeric" [ngModel]="booking()!.postalCode" (ngModelChange)="updateBooking({ postalCode: $event })" /></label>
                      <label class="carrier-field">Kode kurir<input name="bookCompany" [ngModel]="booking()!.courierCompany" (ngModelChange)="updateBooking({ courierCompany: $event })" placeholder="jne" /></label>
                      <label class="carrier-field">Jenis layanan<input name="bookType" [ngModel]="booking()!.courierType" (ngModelChange)="updateBooking({ courierType: $event })" placeholder="reg" /></label>
                      <label class="carrier-field">Penjemputan
                        <select name="bookDelivery" [ngModel]="booking()!.deliveryType" (ngModelChange)="updateBooking({ deliveryType: $event })">
                          <option value="now">Segera</option><option value="scheduled">Terjadwal</option>
                        </select>
                      </label>
                      <label class="carrier-field carrier-wide">Catatan<input name="bookNote" [ngModel]="booking()!.note" (ngModelChange)="updateBooking({ note: $event })" /></label>
                    </div>
                    <p class="carrier-note">Barang: @for (item of booking()!.items; track $index) { {{ item.quantity }} × {{ item.name }}{{ $last ? '' : ', ' }} }</p>
                    <div class="carrier-actions">
                      <button class="admin-primary-button" type="button" [disabled]="saving()" (click)="book(row)">{{ saving() ? 'Memesan...' : 'Pesan kurir' }}</button>
                      <button class="table-edit-button" type="button" [disabled]="saving()" (click)="booking.set(null)">Batal</button>
                    </div>
                  </td></tr>
                }
              }
            </tbody>
          </table></div>
        }
      </section>

      <section class="admin-section" aria-label="Kiriman yang sudah dipesan ke kurir">
        <h2 class="carrier-title">Kiriman via kurir</h2>
        @if (!booked().length) { <div class="admin-empty">Belum ada kiriman yang dipesan ke kurir.</div> }
        @else {
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>PENERIMA</th><th>KURIR</th><th>NO. RESI</th><th>STATUS</th><th></th></tr></thead>
            <tbody>
              @for (row of booked(); track row.shipment.id) {
                <tr>
                  <td>{{ row.order.recipientName || '-' }}</td>
                  <td>{{ row.shipment.carrier }}</td>
                  <td>{{ row.shipment.trackingNumber || '-' }}</td>
                  <td>{{ shipmentStatusLabel(row.shipment.status) }}</td>
                  <td class="carrier-actions">
                    <button class="table-edit-button" type="button" [disabled]="!row.shipment.providerTrackingId" (click)="track(row)">Lacak</button>
                    <button class="table-edit-button" type="button" [disabled]="row.shipment.status !== 'shipped' || saving()" (click)="cancel(row)">Batalkan</button>
                  </td>
                </tr>
                @if (tracking()?.key === row.shipment.id) {
                  <tr class="carrier-form-row"><td colspan="5">
                    <p><strong>Status kurir:</strong> {{ tracking()!.data.status || '-' }}
                      @if (tracking()!.data.courier?.driver_name) { · Kurir {{ tracking()!.data.courier?.driver_name }} }</p>
                    <ul class="carrier-history">
                      @for (event of tracking()!.data.history ?? []; track $index) {
                        <li><span>{{ event.updated_at | date: 'dd MMM HH:mm' }}</span> {{ event.note || event.status }}</li>
                      } @empty { <li>Belum ada riwayat pelacakan.</li> }
                    </ul>
                  </td></tr>
                }
              }
            </tbody>
          </table></div>
        }
      </section>
    </app-admin-shell>
  `,
  styles: `
    .carrier-title { margin: 0 0 12px; font-size: 16px; }
    .carrier-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .carrier-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 12px; }
    .carrier-field { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: #536079; }
    .carrier-field input, .carrier-field select, .carrier-items input { min-height: 36px; padding: 6px 8px; border: 1px solid #d7deea; border-radius: 6px; font: inherit; }
    .carrier-items input { width: 100%; min-width: 80px; }
    .carrier-wide { grid-column: span 2; }
    .carrier-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
    .carrier-note { font-size: 12px; color: #6b768c; }
    .carrier-wrap { max-width: 280px; white-space: normal; }
    .carrier-form-row td { background: #f8fafc; }
    .carrier-history { margin: 0; padding-left: 18px; font-size: 13px; }
    .carrier-history span { color: #6b768c; margin-right: 6px; }
  `,
})
export class CarrierShipmentsPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly shipping = inject(StoreShippingApiService);
  private readonly workflow = inject(InventoryWorkflowApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected quotePostalCode = '';
  protected quoteCouriers = '';
  protected readonly quoteItems = signal<CarrierQuoteItem[]>([emptyItem()]);
  protected readonly rates = signal<CarrierRate[]>([]);
  protected readonly chosenRate = signal<CarrierRate | null>(null);
  protected readonly orders = signal<FulfillmentOrder[]>([]);
  protected readonly booking = signal<BookingDraft | null>(null);
  protected readonly tracking = signal<{ key: string; data: CarrierTracking } | null>(null);
  protected readonly loading = signal(false);
  protected readonly quoting = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  private readonly split = computed(() => splitShipments(this.orders()));
  protected readonly unbooked = computed(() => this.split().unbooked);
  protected readonly booked = computed(() => this.split().booked);

  ngOnInit(): void { this.load(); }

  protected load(): void {
    this.loading.set(true);
    forkJoin([
      this.workflow.getFulfillmentOrders({ status: 'shipped', limit: 100 }),
      this.workflow.getFulfillmentOrders({ status: 'partially_shipped', limit: 100 }),
      this.workflow.getFulfillmentOrders({ status: 'delivered', limit: 50 }),
    ]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (pages) => { this.orders.set(pages.flatMap((page) => page.data)); this.loading.set(false); },
      error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, 'Daftar kiriman tidak dapat dimuat.')); },
    });
  }

  protected addItem(): void { this.quoteItems.update((items) => [...items, emptyItem()]); }
  protected removeItem(index: number): void { this.quoteItems.update((items) => items.filter((_, position) => position !== index)); }
  protected updateItem(index: number, change: Partial<CarrierQuoteItem>): void {
    this.quoteItems.update((items) => items.map((item, position) => (position === index ? { ...item, ...change } : item)));
  }

  protected quote(): void {
    const postalCode = this.quotePostalCode.trim();
    if (!POSTAL_CODE.test(postalCode)) { this.errorMessage.set('Kode pos tujuan harus 5 sampai 10 digit angka.'); return; }
    const items = this.quoteItems().map((item) => ({ ...item, name: item.name.trim() }));
    if (items.some((item) => !item.name || item.quantity < 1 || item.weightGrams < 1 || item.value < 0)) {
      this.errorMessage.set('Setiap barang perlu nama, jumlah minimal 1, berat minimal 1 gram, dan nilai tidak negatif.');
      return;
    }
    this.quoting.set(true);
    this.shipping.quoteCarrierRates({ postalCode, couriers: this.quoteCouriers.trim() || undefined, items })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (result) => {
          this.quoting.set(false);
          const pricing = [...(result.pricing ?? [])].sort((a, b) => a.price - b.price);
          this.rates.set(pricing);
          if (!pricing.length) this.errorMessage.set('Tidak ada tarif kurir untuk tujuan ini.');
        },
        error: (error: unknown) => { this.quoting.set(false); this.errorMessage.set(apiErrorMessage(error, 'Tarif kurir tidak dapat dihitung.')); },
      });
  }

  protected chooseRate(rate: CarrierRate): void {
    this.chosenRate.set(rate);
    this.booking.update((draft) => (draft ? { ...draft, courierCompany: rate.company, courierType: rate.type } : draft));
    this.successMessage.set(`${rate.courier_name} ${rate.courier_service_name} dipakai untuk pemesanan kurir berikutnya.`);
  }

  protected startBooking(row: ShipmentRow): void {
    const rate = this.chosenRate();
    const saleItems = new Map((row.order.sale?.items ?? []).map((item) => [item.id, item]));
    this.tracking.set(null);
    this.booking.set({
      key: row.shipment.id,
      contactName: row.order.recipientName ?? row.order.sale?.customer?.name ?? '',
      contactPhone: row.order.sale?.customer?.phone ?? row.order.sale?.customerPhone ?? '',
      address: row.order.deliveryAddress ?? '',
      postalCode: this.quotePostalCode,
      courierCompany: rate?.company ?? '',
      courierType: rate?.type ?? '',
      deliveryType: 'now',
      note: '',
      items: row.shipment.items.map((line) => {
        const saleItem = saleItems.get(line.saleItemId) as { productName?: string; unitPrice?: string | number } | undefined;
        return {
          name: line.saleItem?.name ?? saleItem?.productName ?? 'Barang',
          value: Number(saleItem?.unitPrice ?? 0),
          quantity: Math.max(1, Math.round(Number(line.quantity))),
          weight: 1000,
        };
      }),
    });
  }

  protected updateBooking(change: Partial<BookingDraft>): void { this.booking.update((draft) => (draft ? { ...draft, ...change } : draft)); }

  protected book(row: ShipmentRow): void {
    const draft = this.booking();
    if (!draft) return;
    const missing = [['nama penerima', draft.contactName], ['telepon penerima', draft.contactPhone], ['alamat', draft.address],
      ['kode kurir', draft.courierCompany], ['jenis layanan', draft.courierType]].filter(([, value]) => !String(value).trim()).map(([label]) => label);
    if (missing.length) { this.errorMessage.set(`Lengkapi ${missing.join(', ')}.`); return; }
    if (draft.postalCode && !POSTAL_CODE.test(draft.postalCode.trim())) { this.errorMessage.set('Kode pos harus 5 sampai 10 digit angka.'); return; }
    const payload: CarrierShipmentPayload = {
      destination_contact_name: draft.contactName.trim(),
      destination_contact_phone: draft.contactPhone.trim(),
      destination_address: draft.address.trim(),
      ...(draft.postalCode.trim() ? { destination_postal_code: Number(draft.postalCode.trim()) } : {}),
      courier_company: draft.courierCompany.trim().toLowerCase(),
      courier_type: draft.courierType.trim().toLowerCase(),
      delivery_type: draft.deliveryType,
      ...(draft.note.trim() ? { order_note: draft.note.trim() } : {}),
      items: draft.items,
    };
    this.saving.set(true);
    this.shipping.createCarrierShipment(row.shipment.id, payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.booking.set(null);
        this.successMessage.set(`Kurir dipesan${result.trackingNumber ? `, resi ${result.trackingNumber}` : ''}.`);
        this.load();
      },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, 'Kurir tidak dapat dipesan.')); },
    });
  }

  protected track(row: ShipmentRow): void {
    const trackingId = row.shipment.providerTrackingId;
    if (!trackingId) return;
    this.booking.set(null);
    this.shipping.trackCarrierShipment(trackingId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.tracking.set({ key: row.shipment.id, data }),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Status pelacakan tidak dapat dimuat.')),
    });
  }

  protected cancel(row: ShipmentRow): void {
    const shipmentId = row.shipment.providerShipmentId;
    if (!shipmentId || !globalThis.confirm(`Batalkan pemesanan kurir untuk ${row.order.recipientName ?? 'kiriman ini'}?`)) return;
    this.saving.set(true);
    this.shipping.cancelCarrierShipment(shipmentId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.successMessage.set('Pemesanan kurir dibatalkan.'); this.load(); },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, 'Pemesanan kurir tidak dapat dibatalkan.')); },
    });
  }

  protected shipmentStatusLabel(status: LocalShipment['status']): string {
    return { shipped: 'Dalam pengiriman', delivered: 'Terkirim', cancelled: 'Dibatalkan' }[status] ?? status;
  }
  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
}
