import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface BranchOption { id: string; code: string; name: string; legalEntityId?: string | null; }
interface LegalEntity { id: string; code: string; name: string; taxId: string | null; functionalCurrency: string; branches: BranchOption[]; }
interface TrialBalance { entity: LegalEntity; from: string; to: string; branches: BranchOption[]; rows: Array<{ accountCode: string; accountName: string; accountType: string; debit: string; credit: string; balance: string }>; totalDebit: string; totalCredit: string; balanced: boolean; }

@Component({
  selector: 'app-accounting-consolidation-page', imports: [FormsModule, DecimalPipe, DatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="consolidation-page"><header><span class="eyebrow">AKUNTANSI</span><h1>Entitas & konsolidasi</h1><p>Kelompokkan cabang ke badan usaha dan lihat neraca saldo gabungan berdasarkan jurnal yang sudah diposting.</p></header>
      @if (error()) { <p class="notice error" role="alert">{{ error() }}</p> } @if (success()) { <p class="notice" role="status">{{ success() }}</p> }
      <section class="panel"><h2>{{ editingId() ? 'Ubah entitas' : 'Daftarkan entitas' }}</h2><form (ngSubmit)="save()">
        <label>Kode<input name="code" required maxlength="40" [(ngModel)]="code" /></label><label>Nama entitas<input name="name" required maxlength="160" [(ngModel)]="name" /></label><label>NPWP<input name="taxId" maxlength="40" [(ngModel)]="taxId" /></label><label>Mata uang<input name="currency" required maxlength="3" [(ngModel)]="currency" /></label>
        <fieldset><legend>Cabang dalam entitas</legend>@for (branch of branches(); track branch.id) { <label class="check"><input type="checkbox" [checked]="selectedBranchIds().includes(branch.id)" (change)="toggleBranch(branch.id,$any($event.target).checked)" />{{ branch.code }} · {{ branch.name }}{{ branch.legalEntityId && branch.legalEntityId !== editingId() ? ' (sudah terdaftar)' : '' }}</label> }</fieldset>
        <div class="actions"><button [disabled]="busy()" type="submit">{{ editingId() ? 'Simpan entitas' : 'Tambah entitas' }}</button>@if (editingId()) { <button class="secondary" type="button" (click)="resetForm()">Batal</button> }</div>
      </form></section>
      <section class="panel"><h2>Daftar entitas</h2>@if (!entities().length) { <p class="empty">Belum ada entitas.</p> } @else { <div class="table-wrap"><table><thead><tr><th>Kode / entitas</th><th>NPWP</th><th>Mata uang</th><th>Cabang</th><th>Aksi</th></tr></thead><tbody>@for (entity of entities(); track entity.id) { <tr><td>{{ entity.code }} · {{ entity.name }}</td><td>{{ entity.taxId || '—' }}</td><td>{{ entity.functionalCurrency }}</td><td>{{ entity.branches.map(b => b.code).join(', ') || '—' }}</td><td><button class="secondary" type="button" (click)="edit(entity)">Ubah</button></td></tr> }</tbody></table></div> }</section>
      <section class="panel"><h2>Neraca saldo konsolidasi</h2><form class="report-form" (ngSubmit)="loadReport()"><label>Entitas<select name="reportEntity" required [(ngModel)]="reportEntityId"><option value="">Pilih entitas</option>@for (entity of entities(); track entity.id) { <option [value]="entity.id">{{ entity.code }} · {{ entity.name }}</option> }</select></label><label>Dari<input name="from" type="date" required [(ngModel)]="from" /></label><label>Sampai<input name="to" type="date" required [(ngModel)]="to" /></label><button [disabled]="busy() || !entities().length">Tampilkan</button></form>
        @if (report(); as result) { <p class="report-meta">{{ result.entity.name }} · {{ result.from | date:'d MMM y' }} – {{ result.to | date:'d MMM y' }} · Cabang: {{ result.branches.map(b => b.code).join(', ') || 'belum dipetakan' }}</p><div class="table-wrap"><table><thead><tr><th>Akun</th><th>Jenis</th><th>Debit</th><th>Kredit</th><th>Saldo</th></tr></thead><tbody>@for (row of result.rows; track row.accountCode) { <tr><td>{{ row.accountCode }} · {{ row.accountName }}</td><td>{{ row.accountType }}</td><td>{{ row.debit | number:'1.2-2' }}</td><td>{{ row.credit | number:'1.2-2' }}</td><td>{{ row.balance | number:'1.2-2' }}</td></tr> }<tr class="total"><td colspan="2">TOTAL</td><td>{{ result.totalDebit | number:'1.2-2' }}</td><td>{{ result.totalCredit | number:'1.2-2' }}</td><td>{{ result.balanced ? 'Seimbang' : 'Tidak seimbang' }}</td></tr></tbody></table></div> }
        <p class="footnote">Laporan ini menggabungkan saldo jurnal cabang dan jurnal eliminasi antarperusahaan pada periode yang dipilih.</p>
      </section>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100%;padding:clamp(16px,3vw,34px);background:#f5f7fa;color:#192437}.consolidation-page{max-width:1200px;margin:auto}header{margin-bottom:20px}.eyebrow{font-size:10px;letter-spacing:.14em;font-weight:800;color:#315efb}h1{font-size:30px;margin:6px 0}header p,.footnote,.report-meta{color:#697890;line-height:1.5}.panel{background:#fff;border:1px solid #e0e6ef;border-radius:14px;padding:20px;margin:15px 0}.panel h2{font-size:18px;margin:0 0 14px}form{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;align-items:end}label{display:grid;gap:6px;color:#59677d;font-size:12px;font-weight:650}input,select{min-height:40px;border:1px solid #d5deea;border-radius:8px;padding:8px 10px;font:inherit;color:#192437}fieldset{grid-column:1/-1;border:1px solid #e0e6ef;border-radius:9px;padding:12px;display:flex;flex-wrap:wrap;gap:9px 16px}legend{padding:0 6px;color:#59677d;font-size:12px;font-weight:700}.check{display:flex;align-items:center;gap:7px}.check input{min-height:0}.actions{display:flex;gap:8px}button{border:0;border-radius:8px;padding:9px 13px;background:#315efb;color:white;font-weight:650;cursor:pointer}.secondary{background:#edf1f7;color:#44536b}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:11px;border-bottom:1px solid #edf0f4;white-space:nowrap}th{background:#f8f9fc;color:#66748a;font-size:10px;letter-spacing:.06em}.total{font-weight:800;background:#f8f9fc}.notice{padding:11px 14px;border-radius:9px;background:#eaf6ee;color:#247148}.notice.error{background:#fff0ed;color:#ad3529}.empty{text-align:center;color:#758198;padding:20px}.report-form{margin-bottom:12px}.footnote{font-size:12px;margin-top:13px}@media(max-width:600px){.panel{padding:15px}h1{font-size:25px}}
  `],
})
export class AccountingConsolidationPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly entities = signal<LegalEntity[]>([]); protected readonly branches = signal<BranchOption[]>([]);
  protected readonly report = signal<TrialBalance | null>(null); protected readonly error = signal(''); protected readonly success = signal('');
  protected readonly busy = signal(false); protected readonly editingId = signal(''); protected readonly selectedBranchIds = signal<string[]>([]);
  protected code = ''; protected name = ''; protected taxId = ''; protected currency = 'IDR'; protected reportEntityId = '';
  protected from = `${new Date().getFullYear()}-01-01`; protected to = new Date().toISOString().slice(0,10);
  ngOnInit(): void { this.load(); }
  private load(): void {
    this.http.get<{data:LegalEntity[]}>('/api/v1/accounting/consolidation/entities').subscribe({next:r=>this.entities.set(r.data),error:e=>this.error.set(e.error?.message||'Entitas gagal dimuat.')});
    this.http.get<{data:BranchOption[]}>('/api/v1/branches').subscribe({next:r=>this.branches.set(r.data),error:e=>this.error.set(e.error?.message||'Cabang gagal dimuat.')});
  }
  protected toggleBranch(id:string,checked:boolean):void { this.selectedBranchIds.update(ids=>checked?[...new Set([...ids,id])]:ids.filter(value=>value!==id)); }
  protected edit(entity:LegalEntity):void { this.editingId.set(entity.id);this.code=entity.code;this.name=entity.name;this.taxId=entity.taxId||'';this.currency=entity.functionalCurrency;this.selectedBranchIds.set(entity.branches.map(x=>x.id)); }
  protected resetForm():void { this.editingId.set('');this.code='';this.name='';this.taxId='';this.currency='IDR';this.selectedBranchIds.set([]); }
  protected save():void {
    this.busy.set(true);this.error.set('');
    const body={code:this.code.trim().toUpperCase(),name:this.name.trim(),taxId:this.taxId.trim()||null,functionalCurrency:this.currency.trim().toUpperCase(),branchIds:this.selectedBranchIds()};
    const id=this.editingId();const request=id?this.http.put(`/api/v1/accounting/consolidation/entities/${id}`,body):this.http.post('/api/v1/accounting/consolidation/entities',body);
    request.subscribe({next:()=>{this.busy.set(false);this.success.set('Entitas dan pemetaan cabang tersimpan.');this.resetForm();this.load();},error:e=>{this.busy.set(false);this.error.set(e.error?.message||'Entitas gagal disimpan.');}});
  }
  protected loadReport():void { this.busy.set(true);this.error.set('');this.http.get<{data:TrialBalance}>('/api/v1/accounting/consolidation/trial-balance',{params:{entityId:this.reportEntityId,from:this.from,to:this.to}}).subscribe({next:r=>{this.report.set(r.data);this.busy.set(false);},error:e=>{this.busy.set(false);this.error.set(e.error?.message||'Neraca saldo gagal dimuat.');}}); }
}
