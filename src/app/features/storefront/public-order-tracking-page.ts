import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { PublicOrderTracking, PublicOrderTrackingApiService } from '../../core/data-access/public-order-tracking-api.service';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, imports: [DatePipe, RouterLink], selector: 'app-public-order-tracking-page', template: `
  <main class="tracking-page"><a routerLink="/shop" class="tracking-brand">TOKO · STATUS PESANAN</a>
    @if (loading()) { <section class="tracking-card"><p>Memuat status pesanan…</p></section> }
    @else if (error()) { <section class="tracking-card"><h1>Tautan tidak tersedia</h1><p>{{error()}}</p><a routerLink="/shop">Kembali ke toko</a></section> }
    @else if (order(); as item) { <section class="tracking-card"><p class="tracking-eyebrow">PESANAN {{item.orderId.slice(0,8)}}</p><h1>Status pengiriman</h1><dl><div><dt>Pembayaran</dt><dd>{{label(item.paymentStatus)}}</dd></div><div><dt>Pemenuhan</dt><dd>{{label(item.fulfillmentStatus)}}</dd></div><div><dt>Jenis</dt><dd>{{label(item.fulfillmentType)}}</dd></div></dl>
      @if (item.shipments.length) { <h2>Riwayat paket</h2><ol>@for (shipment of item.shipments; track shipment.trackingNumber) { <li><strong>{{shipment.carrier}} · {{label(shipment.status)}}</strong><span>Resi: {{shipment.trackingNumber}}</span><small>Dikirim {{shipment.shippedAt | date:'medium'}}</small>@if (shipment.deliveredAt) {<small>Diterima {{shipment.deliveredAt | date:'medium'}}</small>}</li>}</ol> }
      @else { <p class="tracking-note">Nomor resi akan tampil setelah paket dikirim.</p> }
      <small>Tautan ini berlaku sampai {{item.expiresAt | date:'mediumDate'}}.</small></section> }
  </main>`, styles: [`.tracking-page{max-width:720px;margin:4rem auto;padding:1.25rem;color:#172033;font:16px/1.5 system-ui,sans-serif}.tracking-brand{font-weight:800;color:#17694e;text-decoration:none}.tracking-card{margin-top:1.5rem;padding:clamp(1.25rem,4vw,2.5rem);background:#fff;border:1px solid #dfe5e2;border-radius:18px;box-shadow:0 12px 38px #14231a12}.tracking-eyebrow{font-size:.75rem;letter-spacing:.1em;color:#65756d;font-weight:800}h1{font-size:clamp(1.6rem,4vw,2.2rem)}dl{display:grid;gap:.7rem}dl div{display:flex;justify-content:space-between;gap:1rem;padding:.7rem 0;border-bottom:1px solid #e7ece9}dt{color:#58665f}dd{margin:0;font-weight:700;text-align:right}ol{padding-left:1.3rem}li{padding:.8rem 0}li span,li small{display:block}.tracking-note{padding:1rem;background:#f4f7f5;border-radius:10px}small{color:#58665f}`] })
export class PublicOrderTrackingPage implements OnInit {
  private readonly route = inject(ActivatedRoute); private readonly api = inject(PublicOrderTrackingApiService);
  protected readonly order = signal<PublicOrderTracking | null>(null); protected readonly loading = signal(true); protected readonly error = signal('');
  ngOnInit(): void { const token = this.route.snapshot.paramMap.get('token') ?? ''; this.api.getStatus(token).subscribe({ next: (value) => { this.order.set(value); this.loading.set(false); }, error: (failure: unknown) => { this.error.set(apiErrorMessage(failure, 'Tautan pelacakan tidak valid atau sudah kedaluwarsa.')); this.loading.set(false); } }); }
  protected label(value: string): string { return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()); }
}
