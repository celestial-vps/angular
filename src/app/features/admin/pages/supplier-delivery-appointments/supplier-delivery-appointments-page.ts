import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface PurchaseOrderOption { id: string; status: string; vendor?: { name: string }; warehouse?: { name: string }; }
interface Appointment { id: string; purchaseOrderId: string; vendorName: string; warehouseName: string; dockCode: string; carrierName: string | null; startsAt: string; endsAt: string; status: string; notes: string | null; }
interface ApiEnvelope<T> { data: T; }

@Component({
  selector: 'app-supplier-delivery-appointments-page', imports: [FormsModule, DatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main><header><span>PEMBELIAN & PEMASOK</span><h1>Jadwal Kedatangan Pemasok</h1><p>Atur slot dermaga untuk PO aktif dan pantau proses kedatangan hingga penerimaan selesai.</p></header>
      @if (error()) { <p class="message error" role="alert">{{ error() }}</p> } @if (success()) { <p class="message" role="status">{{ success() }}</p> }
      <section class="panel"><h2>Jadwalkan kedatangan</h2><form (ngSubmit)="create()">
        <label>Purchase order<select name="purchaseOrder" required [(ngModel)]="purchaseOrderId"><option value="">Pilih PO aktif</option>@for (po of purchaseOrders(); track po.id) { <option [value]="po.id">{{ po.vendor?.name || 'Pemasok' }} · {{ po.warehouse?.name || 'Gudang' }} · {{ po.id.slice(0,8) }}</option> }</select></label>
        <label>Dermaga<input name="dockCode" required maxlength="40" [(ngModel)]="dockCode" placeholder="Contoh: D-01" /></label>
        <label>Ekspedisi / kendaraan<input name="carrier" maxlength="160" [(ngModel)]="carrierName" /></label>
        <label>Mulai<input name="startsAt" required type="datetime-local" [(ngModel)]="startsAt" /></label>
        <label>Selesai<input name="endsAt" required type="datetime-local" [(ngModel)]="endsAt" /></label>
        <label class="wide">Catatan<input name="notes" maxlength="1000" [(ngModel)]="notes" /></label><button [disabled]="busy()">{{ busy() ? 'Menyimpan…' : 'Simpan jadwal' }}</button>
      </form></section>
      <section class="panel"><div class="heading"><h2>Jadwal pemasok</h2><button type="button" class="secondary" (click)="loadAppointments()">Muat ulang</button></div>
        @if (!appointments().length) { <p class="empty">Belum ada jadwal kedatangan.</p> } @else { <div class="table-wrap"><table><thead><tr><th>Waktu</th><th>PO / pemasok</th><th>Gudang & dermaga</th><th>Ekspedisi</th><th>Status</th><th>Proses</th></tr></thead><tbody>
          @for (item of appointments(); track item.id) { <tr><td>{{ item.startsAt | date:'medium' }}<small>sampai {{ item.endsAt | date:'shortTime' }}</small></td><td>{{ item.purchaseOrderId.slice(0,8) }} · {{ item.vendorName }}</td><td>{{ item.warehouseName }} · {{ item.dockCode }}</td><td>{{ item.carrierName || '—' }}</td><td><span class="badge">{{ statusLabel(item.status) }}</span></td><td class="actions">@if (item.status === 'scheduled') { <button type="button" (click)="changeStatus(item,'arrived')">Tiba</button><button type="button" class="danger" (click)="changeStatus(item,'cancelled')">Batalkan</button> } @if (item.status === 'arrived') { <button type="button" (click)="changeStatus(item,'unloading')">Mulai bongkar</button> } @if (item.status === 'unloading') { <button type="button" (click)="changeStatus(item,'completed')">Selesai</button> }</td></tr> }
        </tbody></table></div> }
      </section>
    </main>
  `,
  styles: [`:host{display:block;min-height:100%;padding:clamp(16px,3vw,34px);background:#f5f7fa;color:#192437}main{max-width:1300px;margin:auto}header{margin-bottom:20px}header span{font-size:10px;letter-spacing:.13em;font-weight:800;color:#315efb}h1{font-size:30px;margin:6px 0}header p{color:#697890}.panel{background:white;border:1px solid #e0e6ef;border-radius:14px;padding:20px;margin:15px 0}.panel h2{font-size:18px;margin:0 0 15px}form{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;align-items:end}label{display:grid;gap:6px;color:#59677d;font-size:12px;font-weight:650}input,select{min-width:0;min-height:40px;border:1px solid #d5deea;border-radius:8px;padding:8px 10px;font:inherit;color:#192437}.wide{grid-column:span 2}button{border:0;border-radius:8px;padding:9px 12px;background:#315efb;color:white;font-weight:650;cursor:pointer}.secondary{background:#edf1f7;color:#44536b}.danger{background:#fff0ed;color:#ad3529}.heading{display:flex;align-items:center;justify-content:space-between}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;vertical-align:top;padding:11px;border-bottom:1px solid #edf0f4;white-space:nowrap}th{background:#f8f9fc;color:#66748a;font-size:10px;letter-spacing:.06em}td small{display:block;color:#778399;margin-top:4px}.badge{display:inline-block;padding:5px 9px;border-radius:16px;background:#eaf0ff;color:#3153aa}.actions button{margin:2px}.empty{text-align:center;color:#758198;padding:20px}.message{padding:11px 14px;border-radius:9px;background:#eaf6ee;color:#247148}.message.error{background:#fff0ed;color:#ad3529}@media(max-width:620px){h1{font-size:25px}.panel{padding:15px}.wide{grid-column:auto}form{grid-template-columns:1fr}}`]
})
export class SupplierDeliveryAppointmentsPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly appointments = signal<Appointment[]>([]); protected readonly purchaseOrders = signal<PurchaseOrderOption[]>([]);
  protected readonly error = signal(''); protected readonly success = signal(''); protected readonly busy = signal(false);
  protected purchaseOrderId = ''; protected dockCode = ''; protected carrierName = ''; protected notes = '';
  private localDateTime(offsetHours: number): string { const date = new Date(Date.now() + offsetHours * 3600000); const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000); return local.toISOString().slice(0,16); }
  protected startsAt = this.localDateTime(24); protected endsAt = this.localDateTime(25);
  ngOnInit(): void {
    this.loadAppointments();
    this.http.get<ApiEnvelope<{data:PurchaseOrderOption[]}>>('/api/v1/inventory/purchase-orders',{params:{status:'all',page:1,limit:100}}).subscribe({next:r=>this.purchaseOrders.set(r.data.data.filter(po=>['ordered','partially_received'].includes(po.status))),error:()=>this.error.set('PO aktif gagal dimuat.')});
  }
  protected loadAppointments(): void { this.http.get<ApiEnvelope<Appointment[]>>('/api/v1/supplier-delivery-appointments').subscribe({next:r=>this.appointments.set(r.data),error:e=>this.error.set(e.error?.message||'Jadwal gagal dimuat.')}); }
  protected create(): void {
    this.busy.set(true);this.error.set('');this.success.set('');
    this.http.post('/api/v1/supplier-delivery-appointments',{purchaseOrderId:this.purchaseOrderId,dockCode:this.dockCode.trim(),carrierName:this.carrierName.trim()||null,startsAt:new Date(this.startsAt).toISOString(),endsAt:new Date(this.endsAt).toISOString(),notes:this.notes.trim()||null}).subscribe({
      next:()=>{this.busy.set(false);this.success.set('Jadwal kedatangan tersimpan.');this.purchaseOrderId='';this.dockCode='';this.carrierName='';this.notes='';this.loadAppointments();},
      error:e=>{this.busy.set(false);this.error.set(e.error?.message||'Jadwal gagal disimpan.');}
    });
  }
  protected changeStatus(item:Appointment,status:string):void { this.http.patch(`/api/v1/supplier-delivery-appointments/${item.id}/status`,{status}).subscribe({next:()=>{this.success.set('Status jadwal diperbarui.');this.loadAppointments();},error:e=>this.error.set(e.error?.message||'Status gagal diperbarui.')}); }
  protected statusLabel(status:string):string { return ({scheduled:'Terjadwal',arrived:'Tiba',unloading:'Bongkar',completed:'Selesai',cancelled:'Dibatalkan'} as Record<string,string>)[status]||status; }
}
