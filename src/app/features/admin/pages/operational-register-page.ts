import { DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { switchMap } from 'rxjs';
import { DeliveryRouteMapComponent, DeliveryRouteMapUpdate } from './delivery-route-map';

interface OperationalField { key: string; label: string; type: 'text'|'date'|'number'|'money'|'latitude'|'longitude'|'select'; required: boolean; options?: Array<{value:string;label:string}>; }
interface OperationalModule { key: string; label: string; group: string; fields: OperationalField[]; }
interface OperationalRecord { id: string; reference: string; title: string; data: Record<string, unknown>; status: 'pending_review'|'approved'|'rejected'|'closed'; reviewNote: string|null; createdAt: string; createdByName: string; reviewedByName: string|null; }

@Component({
  selector: 'app-operational-register-page',
  imports: [FormsModule, DatePipe, DeliveryRouteMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <header><span class="eyebrow">{{module()?.group||'OPERASIONAL'}}</span><h1>{{module()?.label||'Memuat menu…'}}</h1>
        <p>Catat informasi, simpan bukti rujukan, lalu kirim untuk tinjauan administrator.</p></header>
      <p class="notice error" role="alert" [hidden]="!error()">{{error()}}</p>
      <p class="notice" role="status" [hidden]="!success()">{{success()}}</p>
      @if (routeMapEnabled()) { <app-delivery-route-map (routeUpdated)="applyRouteMapUpdate($event)" /> }
      <section class="panel"><h2>Catatan baru</h2><form (ngSubmit)="create()">
        <label>Judul catatan<input required maxlength="180" name="recordTitle" [(ngModel)]="title" /></label>
        @for (field of module()?.fields ?? []; track field.key) {
          <label>{{field.label}}
            @if (field.type==='select') {
              <select [required]="field.required" [name]="'field-'+field.key" [ngModel]="value(field.key)" (ngModelChange)="setValue(field.key,$event)">
                <option value="">Pilih…</option>
                @for (option of field.options||[]; track option.value) { <option [value]="option.value">{{option.label}}</option> }
              </select>
            } @else {
            <input [required]="field.required" [type]="inputType(field.type)" [step]="field.type==='latitude'||field.type==='longitude'?'0.000001':field.type==='number'?'0.0001':field.type==='money'?'0.01':null" [name]="'field-'+field.key" [ngModel]="value(field.key)" (ngModelChange)="setValue(field.key,$event)" />
            }
          </label>
        }
        <button [disabled]="saving()">{{saving()?'Menyimpan…':'Simpan untuk tinjauan'}}</button>
      </form></section>
      <section class="panel"><div class="list-head"><div><h2>Daftar catatan</h2><p>{{records().length}} catatan dimuat</p></div>
        <label class="status-filter">Status<select [(ngModel)]="statusFilter" (ngModelChange)="loadRecords(moduleKey)"><option value="all">Semua</option><option value="pending_review">Menunggu tinjauan</option><option value="approved">Disetujui</option><option value="rejected">Ditolak</option><option value="closed">Ditutup</option></select></label>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Referensi / judul</th><th>Detail</th><th>Status</th><th>Dibuat</th><th>Tinjauan</th><th>Aksi</th></tr></thead><tbody>
        @for (row of records(); track row.id) {
          <tr><td><strong>{{row.title}}</strong><small>{{row.reference}}</small></td>
            <td><details><summary>Lihat detail</summary><dl>@for (field of module()?.fields ?? []; track field.key) { <dt>{{field.label}}</dt><dd>{{display(row.data[field.key])}}</dd> }</dl></details></td>
            <td><span class="status" [class]="'status '+row.status">{{statusLabel(row.status)}}</span><small>{{row.reviewNote||''}}</small></td>
            <td>{{row.createdByName}}<small>{{row.createdAt|date:'medium'}}</small></td><td>{{row.reviewedByName||'—'}}</td>
            <td class="actions"><button type="button" [hidden]="row.status!=='pending_review'" (click)="review(moduleKey,row,'approved')">Setujui</button><button class="reject" type="button" [hidden]="row.status!=='pending_review'" (click)="review(moduleKey,row,'rejected')">Tolak</button><button class="secondary" type="button" [hidden]="row.status!=='approved'" (click)="review(moduleKey,row,'closed')">Tutup</button></td>
          </tr>
        }
      </tbody></table></div>
      <p class="empty" [hidden]="records().length>0">Belum ada catatan untuk menu ini.</p></section>
    </main>
  `,
  styles: [`:host{display:block;min-height:100%;padding:clamp(16px,3vw,34px);background:#f5f7fa;color:#192437}.page{max-width:1250px;margin:auto}header{margin-bottom:20px}.eyebrow{font-size:10px;letter-spacing:.14em;font-weight:800;color:#315efb}h1{font-size:29px;margin:6px 0}header p,.list-head p{color:#697890;line-height:1.5}.panel{background:#fff;border:1px solid #e0e6ef;border-radius:14px;padding:20px;margin:15px 0}.panel h2{font-size:18px;margin:0 0 14px}form{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;align-items:end}label{display:grid;gap:6px;color:#59677d;font-size:12px;font-weight:650}input,select{min-height:40px;border:1px solid #d5deea;border-radius:8px;padding:8px 10px;font:inherit;color:#192437;background:white}button{border:0;border-radius:8px;padding:9px 13px;background:#315efb;color:#fff;font-weight:650;cursor:pointer}button:disabled{opacity:.55}.secondary{background:#edf1f7;color:#45536b}.reject{background:#a53d32}.list-head{display:flex;justify-content:space-between;align-items:center;gap:16px}.list-head h2{margin:0}.list-head p{margin:4px 0 0;font-size:12px}.status-filter{min-width:180px}.table-wrap{overflow:auto;margin-top:13px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid #edf0f4;min-width:110px}th{background:#f8f9fc;color:#65728a;font-size:10px;letter-spacing:.05em}td small{display:block;color:#7a879b;margin-top:4px}.actions{min-width:130px}.actions button{margin:2px;font-size:11px}.status{display:inline-block;padding:4px 8px;border-radius:20px;background:#eef1f5;color:#4d5a6e;font-size:11px}.status.approved{background:#e8f6ed;color:#257044}.status.rejected{background:#fff0ed;color:#ad3529}.status.closed{background:#eaf1fb;color:#365886}.status.pending_review{background:#fff6df;color:#876418}details{max-width:300px}summary{cursor:pointer;color:#315efb}dl{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px}dt{color:#78859a}dd{margin:0;overflow-wrap:anywhere}.notice{padding:11px 14px;border-radius:9px;background:#eaf6ee;color:#247148}.notice.error{background:#fff0ed;color:#ad3529}.empty{text-align:center;color:#758198;padding:20px}@media(max-width:600px){.panel{padding:15px}h1{font-size:24px}.list-head{align-items:flex-start;flex-direction:column}}`],
})
export class OperationalRegisterPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  protected readonly module = signal<OperationalModule|null>(null);
  protected readonly records = signal<OperationalRecord[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly routeMapEnabled = signal(false);
  protected title = '';
  protected statusFilter = 'all';
  private moduleKey = '';
  private values: Record<string, string> = {};

  ngOnInit(): void {
    this.route.paramMap.pipe(switchMap((params) => {
      this.moduleKey = params.get('moduleKey') ?? '';
      this.routeMapEnabled.set(this.moduleKey === 'delivery-route-planning');
      this.values = {};
      this.title = '';
      this.statusFilter = 'all';
      return this.http.get<{data: OperationalModule}>(`/api/v1/operational-registers/${this.moduleKey}/config`);
    })).subscribe({
      next: (response) => { this.module.set(response.data); this.error.set(''); this.loadRecords(response.data.key); },
      error: (error) => { this.module.set(null); this.error.set(error.error?.message || 'Menu operasional gagal dimuat.'); },
    });
  }

  protected value(key: string): string { return this.values[key] ?? ''; }
  protected setValue(key: string, value: string): void { this.values = {...this.values, [key]: value}; }
  protected inputType(type: OperationalField['type']): string { return ['money','number','latitude','longitude'].includes(type) ? 'number' : type; }

  protected applyRouteMapUpdate(update: DeliveryRouteMapUpdate): void {
    const next={...this.values};
    next['originLatitude']=update.origin?String(update.origin.lat):'';
    next['originLongitude']=update.origin?String(update.origin.lon):'';
    next['destinationLatitude']=update.destination?String(update.destination.lat):'';
    next['destinationLongitude']=update.destination?String(update.destination.lon):'';
    next['stopsSummary']=JSON.stringify(update.stops.map((point,index)=>({stop:index+1,latitude:point.lat,longitude:point.lon})));
    if(update.distanceMeters!==undefined){
      next['plannedDistanceKm']=(update.distanceMeters/1000).toFixed(2);
      next['estimatedDurationMinutes']=String(Math.ceil((update.durationSeconds??0)/60));
      next['routeStatus']='ready';
    }
    this.values=next;
  }

  protected loadRecords(moduleKey: string): void {
    const params = new HttpParams().set('status', this.statusFilter);
    this.http.get<{data: OperationalRecord[]}>(`/api/v1/operational-registers/${moduleKey}/records`, {params}).subscribe({
      next: (response) => this.records.set(response.data),
      error: (error) => this.error.set(error.error?.message || 'Daftar catatan gagal dimuat.'),
    });
  }

  protected create(): void {
    const currentModule = this.module();
    if (!currentModule) return;
    this.saving.set(true); this.error.set(''); this.success.set('');
    const data = Object.fromEntries(currentModule.fields.map((field) => [field.key, this.value(field.key)]));
    this.http.post<{data: OperationalRecord}>(`/api/v1/operational-registers/${currentModule.key}/records`, {title: this.title.trim(), data}).subscribe({
      next: () => { this.saving.set(false); this.success.set('Catatan tersimpan dan menunggu tinjauan.'); this.title=''; this.values={}; this.loadRecords(currentModule.key); },
      error: (error) => { this.saving.set(false); this.error.set(error.error?.message || 'Catatan gagal disimpan.'); },
    });
  }

  protected review(moduleKey: string, row: OperationalRecord, decision: 'approved'|'rejected'|'closed'): void {
    const note = window.prompt(decision==='approved'?'Catatan persetujuan (opsional):':decision==='rejected'?'Alasan penolakan:':'Catatan penutupan (opsional):','');
    if (note===null || (decision==='rejected'&&!note.trim())) return;
    this.http.patch(`/api/v1/operational-registers/${moduleKey}/records/${row.id}/review`,{decision,note}).subscribe({
      next: () => { this.success.set('Status catatan diperbarui.'); this.loadRecords(moduleKey); },
      error: (error) => this.error.set(error.error?.message || 'Tinjauan gagal disimpan.'),
    });
  }

  protected display(value: unknown): string {
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  protected statusLabel(status: OperationalRecord['status']): string {
    return ({pending_review:'Menunggu tinjauan',approved:'Disetujui',rejected:'Ditolak',closed:'Ditutup'})[status];
  }
}
