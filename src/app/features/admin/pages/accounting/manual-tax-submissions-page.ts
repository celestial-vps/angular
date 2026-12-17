import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface TaxSubmission {
  id: string; document_type: 'e_faktur' | 'e_bupot'; period_start: string; period_end: string;
  document_count: number; tax_amount: string | number; external_reference: string | null;
  status: 'draft' | 'exported' | 'submitted' | 'accepted' | 'rejected'; notes: string | null;
  created_by_name: string; created_at: string;
}

@Component({
  selector: 'app-manual-tax-submissions-page',
  imports: [DatePipe, DecimalPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="tax-page">
      <header><span class="eyebrow">AKUNTANSI · ADAPTER MANUAL</span><h1>Pelaporan e-Faktur & e-Bupot</h1><p>Catat periode dan nilai pajak, lalu lacak ekspor dan status pelaporan dari provider eksternal. Integrasi provider langsung belum dikonfigurasi.</p></header>
      @if (error()) { <p class="notice error" role="alert">{{ error() }}</p> } @if (success()) { <p class="notice" role="status">{{ success() }}</p> }
      <section class="panel"><h2>Catat periode pelaporan</h2>
        <form (ngSubmit)="create()">
          <label>Jenis dokumen<select name="type" required [(ngModel)]="documentType"><option value="e_faktur">e-Faktur</option><option value="e_bupot">e-Bupot</option></select></label>
          <label>Mulai periode<input name="start" type="date" required [(ngModel)]="periodStart" /></label>
          <label>Akhir periode<input name="end" type="date" required [(ngModel)]="periodEnd" /></label>
          <label>Jumlah dokumen<input name="count" type="number" min="0" step="1" required [(ngModel)]="documentCount" /></label>
          <label>Total pajak (Rp)<input name="amount" type="number" min="0" step="0.01" required [(ngModel)]="taxAmount" /></label>
          <label>Catatan<textarea name="notes" maxlength="1000" [(ngModel)]="notes"></textarea></label>
          <button type="submit" [disabled]="busy()">{{ busy() ? 'Menyimpan…' : 'Simpan draft' }}</button>
        </form>
      </section>
      <section class="panel"><div class="list-head"><h2>Riwayat pelaporan</h2><button class="secondary" type="button" (click)="load()">Muat ulang</button></div>
        @if (!rows().length) { <p class="empty">Belum ada periode pelaporan.</p> } @else { <div class="table-wrap"><table><thead><tr><th>Dokumen</th><th>Periode</th><th>Jumlah</th><th>Nilai pajak</th><th>Referensi eksternal</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
          @for (row of rows(); track row.id) { <tr><td>{{ row.document_type === 'e_faktur' ? 'e-Faktur' : 'e-Bupot' }}<small>{{ row.created_by_name }}</small></td><td>{{ row.period_start | date:'d MMM y' }} – {{ row.period_end | date:'d MMM y' }}</td><td>{{ row.document_count | number }}</td><td>Rp {{ row.tax_amount | number:'1.2-2' }}</td><td>{{ row.external_reference || '—' }}</td><td><span class="status" [class.done]="row.status === 'accepted'">{{ statusLabel(row.status) }}</span></td><td class="actions">
            @if (row.status === 'draft') { <button type="button" (click)="advance(row,'exported')">Tandai diekspor</button> }
            @if (row.status === 'exported' || row.status === 'rejected') { <button type="button" (click)="advance(row,'submitted')">Tandai dikirim</button> }
            @if (row.status === 'submitted') { <button type="button" (click)="advance(row,'accepted')">Diterima</button><button class="reject" type="button" (click)="advance(row,'rejected')">Ditolak</button> }
            @if (row.status === 'draft' || row.status === 'exported') { <button class="secondary" type="button" (click)="exportCsv(row)">Ekspor CSV</button> }
          </td></tr> }
        </tbody></table></div> }
      </section>
      <p class="footnote">Status “diekspor” berarti data siap diproses manual pada aplikasi pajak. Menu ini tidak mengirim data ke DJP.</p>
    </main>
  `,
  styles: [`
    :host{display:block;padding:clamp(16px,3vw,34px);color:#192437;background:#f5f7fa;min-height:100%}.tax-page{max-width:1200px;margin:auto}header{margin-bottom:22px}.eyebrow{font-size:10px;letter-spacing:.14em;font-weight:800;color:#315efb}h1{margin:7px 0;font-size:30px}header p,.footnote{color:#697890;line-height:1.5}.panel{background:#fff;border:1px solid #e1e6ee;border-radius:14px;padding:20px;margin:16px 0}.panel h2{font-size:18px;margin:0 0 15px}form{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:13px;align-items:end}label{display:grid;gap:6px;color:#58667d;font-size:12px;font-weight:650}input,select,textarea{width:100%;min-height:40px;border:1px solid #d7dfeb;border-radius:8px;padding:8px 10px;font:inherit;color:#192437}textarea{min-height:40px;resize:vertical}button{border:0;border-radius:8px;background:#315efb;color:white;padding:9px 12px;font-weight:650;cursor:pointer}button:disabled{opacity:.6}.secondary{background:#eef2f7;color:#45546c}.reject{background:#a83e32}.notice{border-radius:9px;padding:11px 14px;background:#eaf6ee;color:#247148}.notice.error{background:#fff0ed;color:#ad3529}.list-head{display:flex;justify-content:space-between;align-items:center}.list-head h2{margin:0}.table-wrap{overflow:auto;margin-top:14px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{text-align:left;vertical-align:top;padding:11px;border-bottom:1px solid #edf0f4;min-width:110px}th{color:#65728a;font-size:10px;letter-spacing:.06em;background:#f8f9fc}td small{display:block;color:#78859a;margin-top:4px}.status{display:inline-block;border-radius:15px;padding:5px 8px;background:#fff4da;color:#805d0b}.status.done{background:#e8f7ed;color:#227546}.actions{min-width:180px}.actions button{margin:2px;font-size:11px}.empty{text-align:center;color:#758198;padding:22px}@media(max-width:640px){.panel{padding:15px}h1{font-size:25px}}
  `],
})
export class ManualTaxSubmissionsPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly rows = signal<TaxSubmission[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected documentType: 'e_faktur' | 'e_bupot' = 'e_faktur';
  protected periodStart = new Date().toISOString().slice(0, 10);
  protected periodEnd = this.periodStart;
  protected documentCount = 0;
  protected taxAmount: number | null = 0;
  protected notes = '';

  ngOnInit(): void { this.load(); }
  protected load(): void {
    this.http.get<{ data: TaxSubmission[] }>('/api/v1/accounting/tax-submissions').subscribe({
      next: (result) => { this.rows.set(result.data); this.error.set(''); },
      error: (error) => this.error.set(error.error?.message || 'Riwayat pelaporan gagal dimuat. Jalankan migrasi database.'),
    });
  }
  protected create(): void {
    this.busy.set(true); this.error.set(''); this.success.set('');
    this.http.post<{ data: TaxSubmission }>('/api/v1/accounting/tax-submissions', {
      documentType: this.documentType, periodStart: this.periodStart, periodEnd: this.periodEnd,
      documentCount: Number(this.documentCount), taxAmount: this.taxAmount, notes: this.notes.trim() || undefined,
    }).subscribe({ next: () => { this.busy.set(false); this.notes = ''; this.documentCount = 0; this.taxAmount = 0; this.success.set('Draft pelaporan tersimpan.'); this.load(); }, error: (error) => { this.busy.set(false); this.error.set(error.error?.message || 'Draft pelaporan gagal disimpan.'); } });
  }
  protected advance(row: TaxSubmission, status: string): void {
    const externalReference = window.prompt('Nomor referensi eksternal (opsional):', row.external_reference || '');
    if (externalReference === null) return;
    this.http.patch(`/api/v1/accounting/tax-submissions/${row.id}`, { status, externalReference: externalReference.trim() || undefined }).subscribe({
      next: () => { this.success.set('Status pelaporan diperbarui.'); this.load(); },
      error: (error) => this.error.set(error.error?.message || 'Status pelaporan gagal diperbarui.'),
    });
  }
  protected exportCsv(row: TaxSubmission): void {
    const fields = ['jenis,periode_mulai,periode_akhir,jumlah_dokumen,total_pajak,catatan', `${row.document_type},${row.period_start},${row.period_end},${row.document_count},${row.tax_amount},"${(row.notes || '').replaceAll('"', '""')}"`];
    const blob = new Blob(['\uFEFF' + fields.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = `${row.document_type}-${row.period_start}-${row.period_end}.csv`; link.click(); URL.revokeObjectURL(url);
    if (row.status === 'draft') this.advance(row, 'exported');
  }
  protected statusLabel(status: TaxSubmission['status']): string {
    return ({ draft: 'Draft', exported: 'Diekspor', submitted: 'Dikirim', accepted: 'Diterima', rejected: 'Ditolak' })[status];
  }
}
