import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface Product { id: string; name: string; sku: string; salePrice: number | string; }
interface Branch { id: string; name: string; code?: string; }
interface Observation { id: string; productId: string; productName: string; sku: string; ourPrice: number | string; branchId: string | null; branchName: string | null; competitorName: string; competitorPrice: number | string; observedOn: string; source: string | null; notes: string | null; priceDifference: number | string; }

@Component({
  selector: 'app-competitor-prices-page', imports: [FormsModule, DatePipe, DecimalPipe], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main><header><span>PENJUALAN & KANAL</span><h1>Pantauan Harga Kompetitor</h1><p>Catat harga pasar secara manual dan bandingkan dengan harga jual produk di aplikasi.</p></header>
      @if (error()) { <p class="message error" role="alert">{{ error() }}</p> } @if (success()) { <p class="message" role="status">{{ success() }}</p> }
      <section class="panel"><h2>{{ editingId() ? 'Ubah pengamatan' : 'Catat harga pasar' }}</h2><form (ngSubmit)="save()">
        <label>Produk<select name="product" required [(ngModel)]="productId"><option value="">Pilih produk</option>@for (product of products(); track product.id) { <option [value]="product.id">{{ product.sku }} · {{ product.name }}</option> }</select></label>
        <label>Cabang (opsional)<select name="branch" [(ngModel)]="branchId"><option value="">Semua cabang</option>@for (branch of branches(); track branch.id) { <option [value]="branch.id">{{ branch.code }} · {{ branch.name }}</option> }</select></label>
        <label>Nama kompetitor<input name="competitor" required minlength="2" maxlength="160" [(ngModel)]="competitorName" /></label>
        <label>Harga kompetitor<input name="price" required type="number" min="0" step="0.01" [(ngModel)]="competitorPrice" /></label>
        <label>Tanggal diamati<input name="observedOn" required type="date" [(ngModel)]="observedOn" /></label>
        <label>Sumber (opsional)<input name="source" maxlength="300" [(ngModel)]="source" placeholder="URL, toko, atau catatan sumber" /></label>
        <label class="wide">Catatan<input name="notes" maxlength="1000" [(ngModel)]="notes" /></label>
        <div class="actions"><button [disabled]="busy()" type="submit">{{ editingId() ? 'Simpan perubahan' : 'Simpan pengamatan' }}</button>@if (editingId()) { <button class="secondary" type="button" (click)="reset()">Batal</button> }</div>
      </form></section>
      <section class="panel"><div class="heading"><h2>Riwayat harga</h2><button class="secondary" type="button" (click)="load()">Muat ulang</button></div>
        @if (!rows().length) { <p class="empty">Belum ada pengamatan harga.</p> } @else { <div class="table-wrap"><table><thead><tr><th>Produk</th><th>Cabang</th><th>Kompetitor</th><th>Harga kita</th><th>Harga kompetitor</th><th>Selisih</th><th>Tanggal</th><th>Aksi</th></tr></thead><tbody>
          @for (row of rows(); track row.id) { <tr><td><strong>{{ row.productName }}</strong><small>{{ row.sku }}</small></td><td>{{ row.branchName || 'Semua cabang' }}</td><td>{{ row.competitorName }}<small>{{ row.source || '' }}</small></td><td>{{ row.ourPrice | number:'1.2-2' }}</td><td>{{ row.competitorPrice | number:'1.2-2' }}</td><td [class.under]="number(row.priceDifference) < 0" [class.over]="number(row.priceDifference) > 0">{{ row.priceDifference | number:'1.2-2' }}</td><td>{{ row.observedOn | date:'d MMM y' }}</td><td class="actions"><button class="secondary" type="button" (click)="edit(row)">Ubah</button><button class="danger" type="button" (click)="remove(row)">Hapus</button></td></tr> }
        </tbody></table></div> }
      </section>
    </main>
  `,
  styles: [`:host{display:block;min-height:100%;padding:clamp(16px,3vw,34px);background:#f5f7fa;color:#192437}main{max-width:1280px;margin:auto}header{margin-bottom:20px}header span{font-size:10px;letter-spacing:.13em;font-weight:800;color:#315efb}h1{font-size:30px;margin:6px 0}header p{color:#697890}.panel{background:white;border:1px solid #e0e6ef;border-radius:14px;padding:20px;margin:15px 0}.panel h2{font-size:18px;margin:0 0 15px}form{display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:12px}label{display:grid;gap:6px;color:#59677d;font-size:12px;font-weight:650}input,select{min-width:0;min-height:40px;border:1px solid #d5deea;border-radius:8px;padding:8px 10px;font:inherit;color:#192437}.wide{grid-column:span 2}.actions{display:flex;align-items:end;gap:7px}button{border:0;border-radius:8px;padding:9px 12px;background:#315efb;color:white;font-weight:650;cursor:pointer}.secondary{background:#edf1f7;color:#44536b}.danger{background:#fff0ed;color:#ad3529}.heading{display:flex;align-items:center;justify-content:space-between}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;vertical-align:top;padding:11px;border-bottom:1px solid #edf0f4;white-space:nowrap}th{background:#f8f9fc;color:#66748a;font-size:10px;letter-spacing:.06em}td small{display:block;color:#778399;margin-top:4px}.under{color:#ad3529}.over{color:#247148}.empty{text-align:center;color:#758198;padding:20px}.message{padding:11px 14px;border-radius:9px;background:#eaf6ee;color:#247148}.message.error{background:#fff0ed;color:#ad3529}@media(max-width:600px){.panel{padding:15px}h1{font-size:25px}.wide{grid-column:auto}form{grid-template-columns:1fr}}`]
})
export class CompetitorPricesPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly rows = signal<Observation[]>([]); protected readonly products = signal<Product[]>([]); protected readonly branches = signal<Branch[]>([]);
  protected readonly error = signal(''); protected readonly success = signal(''); protected readonly busy = signal(false); protected readonly editingId = signal('');
  protected productId = ''; protected branchId = ''; protected competitorName = ''; protected competitorPrice: number | null = null;
  protected observedOn = new Date().toISOString().slice(0, 10); protected source = ''; protected notes = '';
  ngOnInit(): void {
    this.load();
    this.http.get<{data: Product[]}>('/api/v1/products', { params: { page: 1, limit: 100 } }).subscribe({ next: r => this.products.set(r.data), error: () => this.error.set('Daftar produk gagal dimuat.') });
    this.http.get<{data: Branch[]}>('/api/v1/branches').subscribe({ next: r => this.branches.set(r.data), error: () => {} });
  }
  protected load(): void { this.http.get<{data: Observation[]}>('/api/v1/competitor-prices').subscribe({ next: r => this.rows.set(r.data), error: e => this.error.set(e.error?.message || 'Riwayat harga gagal dimuat.') }); }
  protected number(value: number | string): number { return Number(value); }
  protected edit(row: Observation): void { this.editingId.set(row.id); this.productId=row.productId; this.branchId=row.branchId||''; this.competitorName=row.competitorName; this.competitorPrice=Number(row.competitorPrice); this.observedOn=row.observedOn.slice(0,10); this.source=row.source||''; this.notes=row.notes||''; }
  protected reset(): void { this.editingId.set(''); this.productId=''; this.branchId=''; this.competitorName=''; this.competitorPrice=null; this.observedOn=new Date().toISOString().slice(0,10); this.source=''; this.notes=''; }
  protected save(): void {
    this.busy.set(true); this.error.set(''); this.success.set('');
    const body={productId:this.productId,branchId:this.branchId||null,competitorName:this.competitorName.trim(),competitorPrice:this.competitorPrice,observedOn:this.observedOn,source:this.source.trim()||null,notes:this.notes.trim()||null};
    const id=this.editingId(); const request=id?this.http.put(`/api/v1/competitor-prices/${id}`,body):this.http.post('/api/v1/competitor-prices',body);
    request.subscribe({next:()=>{this.busy.set(false);this.success.set('Pengamatan harga tersimpan.');this.reset();this.load();},error:e=>{this.busy.set(false);this.error.set(e.error?.message||'Pengamatan gagal disimpan.');}});
  }
  protected remove(row: Observation): void { if (!globalThis.confirm(`Hapus catatan harga ${row.competitorName} untuk ${row.productName}?`)) return; this.http.delete(`/api/v1/competitor-prices/${row.id}`).subscribe({next:()=>{this.success.set('Catatan harga dihapus.');this.load();},error:e=>this.error.set(e.error?.message||'Catatan gagal dihapus.')}); }
}
