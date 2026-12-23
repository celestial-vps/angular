import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuditLogApiService, AuditLogEntry } from '../../../../core/data-access/audit-log-api.service';
import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { SavedViewsBar } from '../../../../shared/ui/saved-views/saved-views-bar';
import { buildAuditViewConfiguration, parseAuditViewConfiguration } from './audit-saved-view';

function dateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

@Component({
  selector: 'app-audit-logs-page',
  imports: [DatePipe, FormsModule, SavedViewsBar],
  template: `
    <main class="audit-page">
      <header class="audit-header">
        <div><p class="eyebrow">KEAMANAN & TATA KELOLA</p><h1>Log Audit Aplikasi</h1>
          <p>Telusuri aktivitas dan perubahan data lintas modul.</p></div>
        <button type="button" class="primary-button" [disabled]="loading() || exporting()" (click)="exportCsv()">
          {{ exporting() ? 'Menyiapkan…' : 'Ekspor CSV' }}
        </button>
      </header>

      <app-saved-views-bar resource="admin.audit-logs" [configuration]="savedConfiguration()" (applyView)="applySavedView($event)" />
      <form class="filters" (ngSubmit)="applyFilters()">
        <label>Aksi <input name="action" [ngModel]="actionFilter()" (ngModelChange)="actionFilter.set($event)" placeholder="mis. product.updated" /></label>
        <label>Jenis data <input name="resourceType" [ngModel]="resourceFilter()" (ngModelChange)="resourceFilter.set($event)" placeholder="mis. product" /></label>
        <label>Status <select name="outcome" [ngModel]="outcomeFilter()" (ngModelChange)="outcomeFilter.set($event)">
          <option value="">Semua</option><option value="success">Berhasil</option><option value="failure">Gagal</option>
        </select></label>
        <label>Dari <input name="from" type="date" [ngModel]="fromDate()" (ngModelChange)="fromDate.set($event)" /></label>
        <label>Sampai <input name="to" type="date" [ngModel]="toDate()" (ngModelChange)="toDate.set($event)" /></label>
        <button class="primary-button" type="submit" [disabled]="loading()">Terapkan</button>
      </form>

      @if (error()) { <p class="message error" role="alert">{{ error() }}</p> }
      @if (notice()) { <p class="message" role="status">{{ notice() }}</p> }

      <section class="table-card" aria-label="Aktivitas audit">
        <div class="table-heading"><h2>Aktivitas</h2><span>{{ total() }} catatan</span></div>
        @if (loading()) { <p class="empty">Memuat log audit…</p> }
        @else if (!entries().length) { <p class="empty">Tidak ada catatan untuk filter ini.</p> }
        @else {
          <div class="table-scroll"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Objek</th><th>Request</th><th>Hasil</th><th>Perubahan / alasan</th></tr></thead>
            <tbody>@for (entry of entries(); track entry.id) {
              <tr><td>{{ entry.createdAt | date:'medium' }}</td><td>{{ entry.userId || 'Sistem' }}<small>{{ entry.actorRole || '—' }}</small></td>
                <td><code>{{ entry.action }}</code></td><td>{{ entry.resourceType || '—' }}<small>{{ entry.resourceId || '' }}</small></td>
                <td><code>{{ entry.method || '' }} {{ entry.path || '' }}</code><small>{{ entry.requestId || '' }}</small></td>
                <td><span class="status" [class.failed]="entry.outcome === 'failure'">{{ entry.outcome === 'success' ? 'Berhasil' : entry.outcome }}</span><small>{{ entry.statusCode || '' }}</small></td>
                <td>{{ entry.changedFields?.join(', ') || '—' }}<small>{{ entry.changeReason || '' }}</small></td></tr>
            }</tbody>
          </table></div>
        }
        <footer class="pagination"><span>Halaman {{ page() }} · {{ total() }} catatan</span>
          <div><button type="button" (click)="movePage(-1)" [disabled]="page() <= 1 || loading()">Sebelumnya</button>
          <button type="button" (click)="movePage(1)" [disabled]="page() * pageSize >= total() || loading()">Berikutnya</button></div>
        </footer>
      </section>
    </main>
  `,
  styles: [`
    :host{display:block;padding:clamp(18px,3vw,36px);color:#182235}.audit-page{max-width:1500px;margin:auto}.audit-header{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:24px}.eyebrow{font-size:11px;letter-spacing:.12em;color:#63718a;font-weight:700;margin:0 0 8px}.audit-header h1{margin:0;font-size:clamp(24px,3vw,34px)}.audit-header p:last-child{color:#68758a;margin:8px 0 0}.primary-button{border:0;border-radius:10px;padding:11px 16px;background:#315efb;color:white;font-weight:650;cursor:pointer}.primary-button:disabled{opacity:.55;cursor:wait}.filters{display:flex;flex-wrap:wrap;align-items:end;gap:12px;padding:16px;background:#fff;border:1px solid #e3e8f0;border-radius:14px;margin-bottom:18px}.filters label{display:grid;gap:6px;font-size:12px;font-weight:600;color:#536079;flex:1;min-width:135px}.filters input,.filters select{width:100%;min-height:40px;padding:8px 10px;border:1px solid #d7deea;border-radius:8px;background:#fff;font:inherit;color:#182235}.table-card{background:#fff;border:1px solid #e3e8f0;border-radius:14px;overflow:hidden}.table-heading{display:flex;justify-content:space-between;align-items:center;padding:17px 20px;border-bottom:1px solid #e8edf4}.table-heading h2{font-size:16px;margin:0}.table-heading span,.pagination{color:#68758a;font-size:13px}.table-scroll{overflow:auto}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:12px 14px;border-bottom:1px solid #edf0f5;vertical-align:top;min-width:105px}th{color:#617089;font-size:10px;letter-spacing:.07em;background:#f8f9fc;white-space:nowrap}td small{display:block;color:#7a8699;margin-top:4px;max-width:230px;overflow-wrap:anywhere}td code{font-size:11px;overflow-wrap:anywhere}.status{display:inline-block;padding:4px 8px;border-radius:20px;background:#e9f8ef;color:#1a7541}.status.failed{background:#fff0ed;color:#ae3426}.empty{padding:28px;text-align:center;color:#68758a}.message{padding:11px 14px;border-radius:9px;background:#eef5ff;color:#3151aa}.message.error{background:#fff0ed;color:#ae3426}.pagination{display:flex;justify-content:space-between;align-items:center;padding:13px 18px}.pagination div{display:flex;gap:8px}.pagination button{padding:8px 12px;background:white;border:1px solid #d7deea;border-radius:8px;cursor:pointer}.pagination button:disabled{opacity:.5;cursor:default}@media(max-width:650px){.audit-header{align-items:flex-start;flex-direction:column}.filters label{min-width:calc(50% - 8px)}}
  `],
})
export class AuditLogsPage implements OnInit {
  private readonly api = inject(AuditLogApiService);
  protected readonly entries = signal<AuditLogEntry[]>([]);
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly exporting = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly actionFilter = signal('');
  protected readonly resourceFilter = signal('');
  protected readonly outcomeFilter = signal('');
  protected readonly fromDate = signal(dateValue(new Date(Date.now() - 30 * 86_400_000)));
  protected readonly toDate = signal(dateValue(new Date()));
  protected readonly pageSize = 25;

  protected readonly savedConfiguration = computed<SavedViewConfiguration>(() => buildAuditViewConfiguration({
    action: this.actionFilter(), resourceType: this.resourceFilter(), outcome: this.outcomeFilter(), from: this.fromDate(), to: this.toDate(),
  }, dateValue(new Date())));
  protected applySavedView(configuration: SavedViewConfiguration): void {
    const filters = parseAuditViewConfiguration(configuration, dateValue(new Date()));
    this.actionFilter.set(filters.action); this.resourceFilter.set(filters.resourceType); this.outcomeFilter.set(filters.outcome);
    this.fromDate.set(filters.from); this.toDate.set(filters.to);
    this.applyFilters();
  }
  ngOnInit(): void { this.load(); }

  protected applyFilters(): void { this.page.set(1); this.load(); }

  protected movePage(offset: number): void { this.page.update((value) => value + offset); this.load(); }

  private load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.list({
      page: this.page(), limit: this.pageSize,
      action: this.actionFilter(), resourceType: this.resourceFilter(), outcome: this.outcomeFilter(),
      from: this.fromDate(), to: this.toDate(),
    }).subscribe({
      next: (result) => { this.entries.set(result.data); this.total.set(result.pagination.total); this.loading.set(false); },
      error: (error: { error?: { message?: string; detail?: string } }) => {
        this.entries.set([]); this.total.set(0); this.loading.set(false);
        this.error.set(error.error?.message || error.error?.detail || 'Log audit gagal dimuat.');
      },
    });
  }

  protected exportCsv(): void {
    const from = this.fromDate();
    const to = this.toDate();
    if (!from || !to || from > to) { this.error.set('Tanggal mulai harus sebelum atau sama dengan tanggal akhir.'); return; }
    this.exporting.set(true); this.error.set(''); this.notice.set('');
    this.api.export({
      from, to, action: this.actionFilter(), resourceType: this.resourceFilter(), outcome: this.outcomeFilter(),
    }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a'); link.href = url; link.download = `audit-logs-${from}-to-${to}.csv`;
        link.click(); URL.revokeObjectURL(url); this.exporting.set(false); this.notice.set('Ekspor log audit berhasil diunduh.');
      },
      error: (error: { error?: { message?: string; detail?: string } }) => {
        this.exporting.set(false); this.error.set(error.error?.message || error.error?.detail || 'Ekspor log audit gagal.');
      },
    });
  }
}
