import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RawMaterialApiService } from '../../../../core/data-access/raw-material-api.service';
import { VendorApiService } from '../../../../core/data-access/vendor-api.service';
import { RawMaterial } from '../../domain/models/raw-material.models';
import { Vendor } from '../../domain/models/vendor.models';

interface RequisitionLine { rawMaterialId: string; quantity: number | null; estimatedUnitCost: number | null; notes: string; }
interface RequisitionQuote { id: string; vendor_id: string; vendor_name: string; quote_reference: string; quoted_amount: number | string; valid_until: string | null; notes: string | null; }
interface Requisition {
  id: string; reference: string; needed_by: string | null; purpose: string; status: 'pending' | 'approved' | 'rejected';
  requested_by_name: string; review_note: string | null;
  lines: Array<{ material_name: string; material_sku: string; material_unit: string; quantity: number | string; estimated_unit_cost: number | string | null }>;
  quotes: RequisitionQuote[];
}

@Component({
  selector: 'app-purchase-requisitions-page',
  imports: [DatePipe, FormsModule],
  template: `
    <main class="requisition-page">
      <header><div><span class="eyebrow">PENGADAAN</span><h1>Permintaan Pembelian & RFQ</h1><p>Catat kebutuhan bahan, tinjau permintaan, dan bandingkan penawaran pemasok.</p></div></header>
      @if (error()) { <p class="feedback error" role="alert">{{ error() }}</p> } @if (success()) { <p class="feedback" role="status">{{ success() }}</p> }
      <section class="panel"><h2>Buat permintaan pembelian</h2>
        <form (ngSubmit)="create()">
          <div class="request-fields"><label>Keperluan<input name="purpose" maxlength="1000" required [(ngModel)]="purpose" /></label><label>Dibutuhkan tanggal<input name="neededBy" type="date" [(ngModel)]="neededBy" /></label></div>
          @for (line of draftLines(); track $index; let i = $index) {
            <div class="line-fields"><label>Bahan baku<select [name]="'material-' + i" required [(ngModel)]="line.rawMaterialId"><option value="">Pilih bahan</option>@for (material of materials(); track material.id) { <option [value]="material.id">{{ material.name }} · {{ material.sku }} ({{ material.unit }})</option> }</select></label><label>Jumlah<input [name]="'qty-' + i" type="number" min="0.001" step="0.001" required [(ngModel)]="line.quantity" /></label><label>Estimasi harga/unit<input [name]="'cost-' + i" type="number" min="0" step="0.01" [(ngModel)]="line.estimatedUnitCost" /></label><button type="button" class="link-button" (click)="removeLine(i)" [disabled]="draftLines().length === 1">Hapus</button></div>
          }
          <div class="form-actions"><button type="button" class="secondary" (click)="addLine()">Tambah bahan</button><button type="submit" [disabled]="saving() || !materials().length">{{ saving() ? 'Menyimpan…' : 'Ajukan permintaan' }}</button></div>
        </form>
      </section>
      @if (quoteTarget()) { <section class="panel quote-panel"><h2>Catat penawaran untuk {{ quoteTarget()?.reference }}</h2><form (ngSubmit)="recordQuote()" class="quote-fields"><label>Pemasok<select name="quoteVendor" required [(ngModel)]="quoteVendorId"><option value="">Pilih pemasok</option>@for (vendor of vendors(); track vendor.id) { <option [value]="vendor.id">{{ vendor.name }}</option> }</select></label><label>Nomor penawaran<input name="quoteReference" required maxlength="120" [(ngModel)]="quoteReference" /></label><label>Total penawaran<input name="quotedAmount" required type="number" min="0" step="0.01" [(ngModel)]="quotedAmount" /></label><label>Berlaku sampai<input name="validUntil" type="date" [(ngModel)]="quoteValidUntil" /></label><label>Catatan<input name="quoteNotes" maxlength="1000" [(ngModel)]="quoteNotes" /></label><button type="submit" [disabled]="saving()">Simpan penawaran</button><button type="button" class="secondary" (click)="quoteTarget.set(null)">Tutup</button></form></section> }
      <section class="panel"><div class="list-heading"><h2>Daftar permintaan</h2><button type="button" class="secondary" (click)="load()" [disabled]="loading()">Muat ulang</button></div>
        @if (loading()) { <p class="empty">Memuat permintaan…</p> } @else if (!requests().length) { <p class="empty">Belum ada permintaan pembelian.</p> } @else {
          <div class="table-wrap"><table><thead><tr><th>Referensi / waktu</th><th>Keperluan</th><th>Bahan</th><th>Status</th><th>RFQ / Penawaran</th><th>Tindakan</th></tr></thead><tbody>
          @for (request of requests(); track request.id) { <tr><td><strong>{{ request.reference }}</strong><small>{{ request.requested_by_name }} · {{ request.needed_by ? (request.needed_by | date:'mediumDate') : 'tanpa tenggat' }}</small></td><td>{{ request.purpose }} @if (request.review_note) { <small>Catatan: {{ request.review_note }}</small> }</td><td>@for (line of request.lines; track line.material_sku) { <small>{{ line.material_name }}: {{ line.quantity }} {{ line.material_unit }}@if (line.estimated_unit_cost !== null) { · estimasi {{ money(line.estimated_unit_cost) }} }</small> }</td><td><span class="badge" [class.pending]="request.status === 'pending'">{{ statusLabel(request.status) }}</span></td><td>@for (quote of request.quotes; track quote.id || quote.quote_reference) { <small>{{ quote.vendor_name }} · {{ money(quote.quoted_amount) }} · {{ quote.quote_reference }}</small> } @empty { <small>Belum ada penawaran</small> }</td><td class="actions">@if (request.status === 'pending') { <button type="button" (click)="review(request,'approved')">Setujui</button><button type="button" class="danger" (click)="review(request,'rejected')">Tolak</button> } @if (request.status === 'approved') { <button type="button" class="secondary" (click)="openQuote(request)">Catat RFQ</button> }</td></tr> }
          </tbody></table></div>
        }
      </section>
    </main>
  `,
  styles: [`
    :host{display:block;padding:28px;color:#192437}.requisition-page{max-width:1400px;margin:auto}header{margin:0 0 22px}.eyebrow{font-size:11px;letter-spacing:.12em;color:#61718b;font-weight:700}h1{font-size:30px;margin:6px 0}header p{color:#68758a;margin:0}.panel{background:#fff;border:1px solid #e1e7ef;border-radius:14px;padding:20px;margin:0 0 18px}.panel h2{font-size:17px;margin:0 0 16px}.request-fields,.quote-fields{display:grid;grid-template-columns:2fr 1fr;gap:12px}.line-fields{display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:12px;align-items:end;margin-top:12px}.line-fields label,.request-fields label,.quote-fields label{display:grid;gap:6px;font-size:12px;color:#536079;font-weight:600}.line-fields input,.line-fields select,.request-fields input,.quote-fields input,.quote-fields select{min-width:0;min-height:40px;border:1px solid #d7deea;border-radius:8px;padding:8px 10px;font:inherit;color:#192437}.form-actions,.list-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:16px}.list-heading{margin:0 0 14px}.list-heading h2{margin:0}.form-actions button,.quote-fields button,.actions button{border:0;border-radius:8px;padding:9px 12px;background:#315efb;color:white;font-weight:600;cursor:pointer}.secondary{background:#edf1f8!important;color:#34445e!important}.danger{background:#fff0ed!important;color:#ad3529!important}.link-button{background:transparent;border:0;color:#a32e28;padding:10px;cursor:pointer}.quote-fields{grid-template-columns:repeat(auto-fit,minmax(150px,1fr));align-items:end}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;vertical-align:top;padding:12px;border-bottom:1px solid #edf0f4;min-width:115px}th{background:#f8f9fc;color:#65728a;font-size:10px;letter-spacing:.07em}td small{display:block;color:#778399;margin-top:5px}.actions{min-width:130px}.actions button{margin:2px}.badge{display:inline-block;border-radius:18px;background:#e8f7ed;color:#227546;padding:5px 9px}.badge.pending{background:#fff4da;color:#805d0b}.empty{text-align:center;color:#718098;padding:22px}.feedback{padding:11px 14px;background:#eaf6ee;color:#247148;border-radius:9px}.feedback.error{background:#fff0ed;color:#ad3529}.quote-panel{border-color:#aebdf8}@media(max-width:700px){:host{padding:16px}.request-fields,.line-fields{grid-template-columns:1fr}.line-fields{align-items:stretch}}
  `],
})
export class PurchaseRequisitionsPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly materialsApi = inject(RawMaterialApiService);
  private readonly vendorsApi = inject(VendorApiService);
  protected readonly requests = signal<Requisition[]>([]);
  protected readonly materials = signal<RawMaterial[]>([]);
  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly draftLines = signal<RequisitionLine[]>([this.emptyLine()]);
  protected readonly quoteTarget = signal<Requisition | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly money = (value: number | string | null) => value == null ? '—' : `Rp ${Number(value).toLocaleString('id-ID')}`;
  protected purpose = '';
  protected neededBy = '';
  protected quoteVendorId = '';
  protected quoteReference = '';
  protected quotedAmount: number | null = null;
  protected quoteValidUntil = '';
  protected quoteNotes = '';

  ngOnInit(): void {
    this.load();
    this.materialsApi.getRawMaterials({ page: 1, limit: 500 }).subscribe({ next: (page) => this.materials.set(page.data), error: () => this.error.set('Daftar bahan baku gagal dimuat.') });
    this.vendorsApi.getVendors({ page: 1, limit: 500, activeOnly: true }).subscribe({ next: (page) => this.vendors.set(page.data), error: () => this.error.set('Daftar pemasok gagal dimuat.') });
  }

  protected addLine(): void { this.draftLines.update((lines) => [...lines, this.emptyLine()]); }
  protected removeLine(index: number): void { this.draftLines.update((lines) => lines.filter((_line, i) => i !== index)); }
  protected statusLabel(status: Requisition['status']): string { return status === 'pending' ? 'Menunggu' : status === 'approved' ? 'Disetujui' : 'Ditolak'; }

  protected load(): void {
    this.loading.set(true);
    this.http.get<{ data: Requisition[] }>('/api/v1/purchase-requisitions').subscribe({
      next: (result) => { this.requests.set(result.data); this.loading.set(false); },
      error: () => { this.error.set('Permintaan pembelian gagal dimuat. Jalankan migrasi database terbaru.'); this.loading.set(false); },
    });
  }

  protected create(): void {
    this.error.set(''); this.success.set('');
    if (!this.purpose.trim() || this.draftLines().some((line) => !line.rawMaterialId || !Number(line.quantity) || Number(line.quantity) <= 0)) {
      this.error.set('Lengkapi keperluan, bahan baku, dan jumlah yang valid.'); return;
    }
    this.saving.set(true);
    this.http.post('/api/v1/purchase-requisitions', { purpose: this.purpose.trim(), neededBy: this.neededBy || undefined, lines: this.draftLines() }).subscribe({
      next: () => { this.success.set('Permintaan pembelian berhasil diajukan.'); this.purpose = ''; this.neededBy = ''; this.draftLines.set([this.emptyLine()]); this.saving.set(false); this.load(); },
      error: (error) => { this.error.set(error.error?.message || 'Permintaan pembelian gagal disimpan.'); this.saving.set(false); },
    });
  }

  protected review(request: Requisition, status: 'approved' | 'rejected'): void {
    const note = window.prompt(status === 'approved' ? `Catatan persetujuan ${request.reference} (opsional):` : `Alasan penolakan ${request.reference}:`, '');
    if (note === null || (status === 'rejected' && !note.trim())) return;
    this.http.patch(`/api/v1/purchase-requisitions/${request.id}/review`, { status, note }).subscribe({ next: () => { this.success.set(`Permintaan ${request.reference} ${this.statusLabel(status).toLowerCase()}.`); this.load(); }, error: (error) => this.error.set(error.error?.message || 'Tinjauan gagal disimpan.') });
  }

  protected openQuote(request: Requisition): void {
    this.quoteTarget.set(request); this.quoteVendorId = ''; this.quoteReference = ''; this.quotedAmount = null; this.quoteValidUntil = ''; this.quoteNotes = '';
  }

  protected recordQuote(): void {
    const request = this.quoteTarget();
    if (!request || !this.quoteVendorId || !this.quoteReference.trim() || this.quotedAmount === null) return;
    this.saving.set(true);
    this.http.post(`/api/v1/purchase-requisitions/${request.id}/quotes`, {
      vendorId: this.quoteVendorId, quoteReference: this.quoteReference.trim(), quotedAmount: this.quotedAmount,
      validUntil: this.quoteValidUntil || undefined, notes: this.quoteNotes.trim() || undefined,
    }).subscribe({ next: () => { this.success.set('Penawaran RFQ berhasil dicatat.'); this.quoteTarget.set(null); this.saving.set(false); this.load(); }, error: (error) => { this.error.set(error.error?.message || 'Penawaran gagal disimpan.'); this.saving.set(false); } });
  }

  private emptyLine(): RequisitionLine { return { rawMaterialId: '', quantity: null, estimatedUnitCost: null, notes: '' }; }
}
