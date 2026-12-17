import { DecimalPipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface BranchOption { id: string; code: string; name: string; }
interface EmissionCategory { category: string; activityCount: number; kgCo2e: string; }
interface EmissionActivity { id: string; branchId: string; branchName: string; activityDate: string; category: string; description: string; quantity: string; unit: string; emissionFactor: string; factorSource: string; kgCo2e: string; }

interface EmissionReport { from: string; to: string; totalKgCo2e: string; byCategory: EmissionCategory[]; entries: EmissionActivity[]; }

const today = new Date().toISOString().slice(0, 10);
const monthStart = `${today.slice(0, 7)}-01`;

@Component({
  selector: 'app-sustainability-emissions-page',
  imports: [FormsModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <header><span class="eyebrow">OPERASIONAL · KEBERLANJUTAN</span><h1>Jejak emisi karbon</h1>
        <p>Catat aktivitas operasional dan faktor emisinya untuk membandingkan estimasi CO₂e per cabang.</p></header>
      @if (error()) { <p class="notice error" role="alert">{{error()}}</p> }
      @if (success()) { <p class="notice" role="status">{{success()}}</p> }
      <section class="summary">
        <article class="metric"><small>Total estimasi CO₂e</small><strong>{{report()?.totalKgCo2e||'0'|number:'1.2-2'}} kg</strong><span>{{from}} s.d. {{to}}</span></article>
        @for (category of report()?.byCategory||[]; track category.category) {
          <article class="metric"><small>{{categoryLabel(category.category)}}</small><strong>{{category.kgCo2e|number:'1.2-2'}} kg</strong><span>{{category.activityCount}} aktivitas</span></article>
        }
      </section>
      <section class="panel"><h2>Catat aktivitas</h2>
        <form (ngSubmit)="create()">
          <label>Cabang<select required name="branch" [(ngModel)]="branchId"><option value="">Pilih cabang</option>@for(branch of branches();track branch.id){<option [value]="branch.id">{{branch.code}} · {{branch.name}}</option>}</select></label>
          <label>Tanggal<input required type="date" name="activityDate" [(ngModel)]="activityDate" /></label>
          <label>Kategori<select name="category" [(ngModel)]="category"><option value="electricity">Listrik</option><option value="fuel">Bahan bakar</option><option value="refrigerant">Refrigeran</option><option value="freight">Pengiriman</option><option value="waste">Limbah</option><option value="other">Lainnya</option></select></label>
          <label>Aktivitas<input required maxlength="240" name="description" [(ngModel)]="description" placeholder="Contoh: pemakaian listrik toko" /></label>
          <label>Jumlah<input required type="number" min="0.0001" step="0.0001" name="quantity" [(ngModel)]="quantity" /></label>
          <label>Satuan<input required maxlength="24" name="unit" [(ngModel)]="unit" placeholder="kWh, liter, kg" /></label>
          <label>Faktor emisi (kg CO₂e/satuan)<input required type="number" min="0" step="0.00000001" name="factor" [(ngModel)]="emissionFactor" /></label>
          <label>Sumber faktor<input required maxlength="240" name="factorSource" [(ngModel)]="factorSource" placeholder="Dokumen atau referensi faktor" /></label>
          <button [disabled]="saving()||!branchId">{{saving()?'Menyimpan…':'Simpan aktivitas'}}</button>
        </form>
        <p class="hint">Nilai CO₂e dihitung dari jumlah × faktor yang dimasukkan. Simpan sumber faktor agar perhitungan dapat ditinjau.</p>
      </section>
      <section class="panel"><div class="list-head"><h2>Ringkasan aktivitas</h2><div class="filters"><label>Dari<input type="date" [(ngModel)]="from" /></label><label>Sampai<input type="date" [(ngModel)]="to" /></label><label>Cabang<select [(ngModel)]="filterBranchId"><option value="">Semua cabang</option>@for(branch of branches();track branch.id){<option [value]="branch.id">{{branch.code}} · {{branch.name}}</option>}</select></label><button class="secondary" type="button" (click)="load()">Terapkan</button></div></div>
        @if(!report()?.entries?.length){<p class="empty">Belum ada aktivitas pada periode ini.</p>}@else{<div class="table-wrap"><table><thead><tr><th>Tanggal / cabang</th><th>Kategori / aktivitas</th><th>Jumlah</th><th>Faktor</th><th>Estimasi CO₂e</th><th>Sumber</th></tr></thead><tbody>@for(row of report()!.entries;track row.id){<tr><td>{{row.activityDate}}<small>{{row.branchName}}</small></td><td>{{categoryLabel(row.category)}}<small>{{row.description}}</small></td><td>{{row.quantity}} {{row.unit}}</td><td>{{row.emissionFactor}}<small>kg CO₂e / {{row.unit}}</small></td><td><strong>{{row.kgCo2e|number:'1.2-4'}} kg</strong></td><td>{{row.factorSource}}</td></tr>}</tbody></table></div>}
      </section>
    </main>
  `,
  styles: [`:host{display:block;min-height:100%;padding:clamp(16px,3vw,34px);background:#f4f7f5;color:#183126}.page{max-width:1250px;margin:auto}header{margin-bottom:20px}.eyebrow{font-size:10px;letter-spacing:.14em;font-weight:800;color:#21805a}h1{font-size:29px;margin:6px 0}header p,.hint{color:#687a70;line-height:1.5}.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}.metric,.panel{background:#fff;border:1px solid #dfe9e2;border-radius:14px;padding:18px}.metric small,.metric span{display:block;color:#718177}.metric strong{display:block;font-size:22px;margin:9px 0}.metric span{font-size:12px}.panel{margin:15px 0}.panel h2{font-size:18px;margin:0 0 14px}form{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;align-items:end}label{display:grid;gap:6px;color:#52655a;font-size:12px;font-weight:650}input,select{min-height:40px;border:1px solid #d3ded6;border-radius:8px;padding:8px 10px;font:inherit;color:#183126;background:#fff}button{border:0;border-radius:8px;padding:10px 14px;background:#18734f;color:white;font-weight:700;cursor:pointer}button:disabled{opacity:.55}.secondary{background:#edf3ee;color:#365a47}.hint{font-size:12px}.list-head{display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap}.list-head h2{margin:0}.filters{display:flex;gap:8px;align-items:end;flex-wrap:wrap}.filters label{min-width:130px}.table-wrap{overflow:auto;margin-top:13px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid #edf1ee;min-width:100px}th{background:#f7faf7;color:#607368;font-size:10px;letter-spacing:.05em}td small{display:block;color:#7a8a80;margin-top:4px}.notice{padding:11px 14px;border-radius:9px;background:#eaf6ee;color:#247148}.notice.error{background:#fff0ed;color:#ad3529}.empty{text-align:center;color:#758198;padding:20px}@media(max-width:600px){.panel,.metric{padding:14px}h1{font-size:24px}.filters{width:100%}.filters label{flex:1}}`],
})
export class SustainabilityEmissionsPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly branches = signal<BranchOption[]>([]);
  protected readonly report = signal<EmissionReport | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected from = monthStart;
  protected to = today;
  protected branchId = '';
  protected filterBranchId = '';
  protected activityDate = today;
  protected category = 'electricity';
  protected description = '';
  protected quantity: number | null = null;
  protected unit = 'kWh';
  protected emissionFactor: number | null = null;
  protected factorSource = '';

  ngOnInit(): void {
    this.http.get<{ data: BranchOption[] }>('/api/v1/branches').subscribe({
      next: (response) => {
        this.branches.set(response.data);
        if (!this.branchId && response.data.length === 1) this.branchId = response.data[0].id;
      },
      error: (error) => this.error.set(error.error?.message || 'Daftar cabang gagal dimuat.'),
    });
    this.load();
  }

  protected load(): void {
    if (!this.from || !this.to || this.from > this.to) {
      this.error.set('Rentang tanggal tidak valid.');
      return;
    }
    let params = new HttpParams().set('from', this.from).set('to', this.to);
    if (this.filterBranchId) params = params.set('branchId', this.filterBranchId);
    this.http.get<{ data: EmissionReport }>('/api/v1/sustainability/emissions', { params }).subscribe({
      next: (response) => { this.report.set(response.data); this.error.set(''); },
      error: (error) => this.error.set(error.error?.message || 'Laporan emisi gagal dimuat.'),
    });
  }

  protected create(): void {
    if (!this.quantity || this.emissionFactor === null || !this.branchId) return;
    this.saving.set(true);
    this.error.set('');
    this.success.set('');
    this.http.post('/api/v1/sustainability/emissions', {
      branchId: this.branchId, activityDate: this.activityDate, category: this.category,
      description: this.description.trim(), quantity: String(this.quantity), unit: this.unit.trim(),
      emissionFactor: String(this.emissionFactor), factorSource: this.factorSource.trim(),
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.success.set('Aktivitas emisi tersimpan.');
        this.description = '';
        this.quantity = null;
        this.emissionFactor = null;
        this.factorSource = '';
        this.load();
      },
      error: (error) => {
        this.saving.set(false);
        this.error.set(error.error?.message || 'Aktivitas emisi gagal disimpan.');
      },
    });
  }

  protected categoryLabel(category: string): string {
    return ({ electricity: 'Listrik', fuel: 'Bahan bakar', refrigerant: 'Refrigeran', freight: 'Pengiriman', waste: 'Limbah', other: 'Lainnya' } as Record<string, string>)[category] ?? category;
  }
}
