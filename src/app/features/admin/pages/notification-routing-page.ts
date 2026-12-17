import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';

interface DeliveryRule { id: string; eventKey: 'payment.done' | 'payment.failed'; channel: 'push' | 'whatsapp'; active: boolean; }
@Component({
  selector: 'app-notification-routing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="routing-page"><header><span class="eyebrow">TATA KELOLA</span><h1>Aturan Perutean Notifikasi</h1><p>Atur kanal push dan WhatsApp untuk hasil pembayaran. Preferensi WhatsApp pelanggan tetap dihormati; pengiriman juga memerlukan provider aktif.</p></header>
      @if (error()) { <p class="notice error" role="alert">{{ error() }}</p> } @if (success()) { <p class="notice" role="status">{{ success() }}</p> }
      @if (loading()) { <p>Memuat aturan…</p> } @else { <section class="rules">@for (row of rules(); track row.id) { <article class="rule"><div><span class="event">{{ row.eventKey === 'payment.done' ? 'Pembayaran berhasil' : 'Pembayaran gagal' }}</span><h2>{{ row.channel === 'push' ? 'Notifikasi push' : 'WhatsApp' }}</h2><p>{{ row.channel === 'push' ? 'Kirim ke perangkat pengguna yang terdaftar.' : 'Kirim template kepada pelanggan yang menyetujui WhatsApp.' }}</p></div><label class="switch"><input type="checkbox" [checked]="row.active" [disabled]="savingId() === row.id" (change)="setActive(row, $any($event.target).checked)"/><span>{{ row.active ? 'Aktif' : 'Nonaktif' }}</span></label></article> }</section> }
      <p class="footnote">Aturan hanya mengendalikan antrean notifikasi baru. Pesan yang sudah masuk antrean tidak dibatalkan.</p>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100%;padding:clamp(18px,3vw,36px);background:#f5f7fa;color:#192437}.routing-page{max-width:980px;margin:auto}header{margin-bottom:22px}.eyebrow{font-size:10px;font-weight:800;letter-spacing:.14em;color:#315efb}h1{font-size:30px;margin:7px 0}header p,.rule p,.footnote{color:#68778e;line-height:1.5}.rules{display:grid;gap:12px}.rule{display:flex;justify-content:space-between;align-items:center;gap:18px;padding:19px;background:white;border:1px solid #e0e6ef;border-radius:13px}.event{font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#315efb;font-weight:750}.rule h2{font-size:17px;margin:5px 0}.rule p{font-size:13px;margin:0}.switch{display:flex;align-items:center;gap:9px;min-width:130px;font-weight:700;font-size:13px}.switch input{width:18px;height:18px;accent-color:#315efb}.notice{padding:11px 14px;border-radius:9px;background:#eaf6ee;color:#247148}.notice.error{background:#fff0ed;color:#ad3529}.footnote{margin-top:18px;font-size:12px}@media(max-width:600px){.rule{align-items:flex-start;flex-direction:column}h1{font-size:25px}}
  `],
})
export class NotificationRoutingPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly rules = signal<DeliveryRule[]>([]);
  protected readonly loading = signal(false);
  protected readonly savingId = signal('');
  protected readonly error = signal('');
  protected readonly success = signal('');
  ngOnInit(): void { this.load(); }
  private load(): void {
    this.loading.set(true);
    this.http.get<{ data: DeliveryRule[] }>('/api/v1/notification-routing-rules').subscribe({
      next: (result) => { this.rules.set(result.data); this.loading.set(false); },
      error: (error) => { this.error.set(error.error?.message || 'Aturan notifikasi gagal dimuat.'); this.loading.set(false); },
    });
  }
  protected setActive(row: DeliveryRule, active: boolean): void {
    this.savingId.set(row.id); this.error.set(''); this.success.set('');
    this.http.patch<{ data: DeliveryRule }>(`/api/v1/notification-routing-rules/${row.id}`, { active }).subscribe({
      next: ({ data }) => { this.rules.update((items) => items.map((item) => item.id === data.id ? data : item)); this.savingId.set(''); this.success.set('Aturan perutean diperbarui.'); },
      error: (error) => { this.savingId.set(''); this.error.set(error.error?.message || 'Aturan gagal diperbarui.'); },
    });
  }
}
