import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface WasteSummary { from: string; to: string; summary: { entryCount: number; quantity: number; estimatedCost: number | string }; rows: Array<{ month: string; category: string; branchName: string; entryCount: number; quantity: number | string; estimatedCost: number | string }>; }

@Component({
  selector: 'app-waste-dashboard-page', imports: [FormsModule, DatePipe, DecimalPipe], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main><header><span>OPERASIONAL & KEBERLANJUTAN</span><h1>Dashboard Limbah</h1><p>Ringkasan catatan barang rusak, kedaluwarsa, kemasan, dan limbah lainnya berdasarkan cabang.</p></header>
      <section class="panel"><form (ngSubmit)="load()"><label>Dari tanggal<input name="from" required type="date" [(ngModel)]="from" /></label><label>Sampai tanggal<input name="to" required type="date" [(ngModel)]="to" /></label><button [disabled]="busy()">{{ busy() ? 'Memuat…' : 'Tampilkan' }}</button></form></section>
      @if (error()) { <p class="message error" role="alert">{{ error() }}</p> }
      @if (report(); as data) {
        <section class="cards"><article><small>Jumlah catatan</small><strong>{{ data.summary.entryCount | number }}</strong></article><article><small>Total kuantitas</small><strong>{{ data.summary.quantity | number:'1.0-3' }}</strong></article><article><small>Estimasi biaya limbah</small><strong>Rp {{ data.summary.estimatedCost | number:'1.0-2' }}</strong></article></section>
        <section class="panel"><h2>Rincian per bulan, kategori, dan cabang</h2>@if (!data.rows.length) { <p class="empty">Tidak ada catatan pada periode ini.</p> } @else { <div class="table-wrap"><table><thead><tr><th>Bulan</th><th>Kategori</th><th>Cabang</th><th>Catatan</th><th>Kuantitas</th><th>Estimasi biaya</th></tr></thead><tbody>@for (row of data.rows; track row.month + row.category + row.branchName) { <tr><td>{{ monthDate(row.month) | date:'MMMM y' }}</td><td>{{ categoryLabel(row.category) }}</td><td>{{ row.branchName }}</td><td>{{ row.entryCount | number }}</td><td>{{ row.quantity | number:'1.0-3' }}</td><td>Rp {{ row.estimatedCost | number:'1.0-2' }}</td></tr> }</tbody></table></div> }</section>
      }
    </main>
  `,
  styles: [`:host{display:block;min-height:100%;padding:clamp(16px,3vw,34px);background:#f5f7fa;color:#192437}main{max-width:1200px;margin:auto}header{margin-bottom:20px}header span{font-size:10px;letter-spacing:.13em;font-weight:800;color:#26775c}h1{font-size:30px;margin:6px 0}header p{color:#697890}.panel,.cards article{background:#fff;border:1px solid #e0e6ef;border-radius:14px;padding:20px;margin:15px 0}.panel h2{font-size:18px;margin:0 0 14px}form{display:flex;align-items:end;gap:12px;flex-wrap:wrap}label{display:grid;gap:6px;color:#59677d;font-size:12px;font-weight:650}input{min-height:40px;border:1px solid #d5deea;border-radius:8px;padding:8px 10px;font:inherit;color:#192437}button{border:0;border-radius:8px;padding:10px 14px;background:#26775c;color:white;font-weight:650;cursor:pointer}.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.cards article{display:grid;gap:8px;margin:0}.cards small{color:#697890}.cards strong{font-size:24px}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:11px;border-bottom:1px solid #edf0f4;white-space:nowrap}th{background:#f8f9fc;color:#66748a;font-size:10px;letter-spacing:.06em}.empty{text-align:center;color:#758198;padding:20px}.message{padding:11px 14px;border-radius:9px;background:#fff0ed;color:#ad3529}@media(max-width:620px){h1{font-size:25px}.cards{grid-template-columns:1fr}.panel{padding:15px}}`]
})
export class WasteDashboardPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly report = signal<WasteSummary | null>(null); protected readonly error = signal(''); protected readonly busy = signal(false);
  protected from = new Date(new Date().getFullYear(), new Date().getMonth() - 11, 1).toISOString().slice(0, 10);
  protected to = new Date().toISOString().slice(0, 10);
  ngOnInit(): void { this.load(); }
  protected load(): void {
    this.busy.set(true); this.error.set('');
    this.http.get<{data: WasteSummary}>('/api/v1/store-operations/sustainability/waste-summary', { params: { from: this.from, to: this.to } }).subscribe({
      next: response => { this.report.set(response.data); this.busy.set(false); },
      error: error => { this.error.set(error.error?.message || 'Ringkasan limbah gagal dimuat.'); this.busy.set(false); }
    });
  }
  protected monthDate(value: string): string { return `${value}-01`; }
  protected categoryLabel(value: string): string { return ({ damaged: 'Rusak', expired: 'Kedaluwarsa', packaging: 'Kemasan', other: 'Lainnya' } as Record<string,string>)[value] || value; }
}
