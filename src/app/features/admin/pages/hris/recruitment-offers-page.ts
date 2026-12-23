import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import {
  HrisGovernanceApiService, HrisOfferStatus, HrisOfferTemplate, HrisRecruitmentOffer,
} from '../../../../core/data-access/hris-governance-api.service';
import { HrisCandidate } from '../../domain/models/hris.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

export const OFFER_STATUS_LABELS: Record<HrisOfferStatus, string> = {
  draft: 'Draft', pending_approval: 'Menunggu persetujuan', approved: 'Disetujui', sent_manually: 'Terkirim',
  accepted: 'Diterima kandidat', declined: 'Ditolak', withdrawn: 'Ditarik',
};
const TEMPLATE_CODE = /^[A-Za-z0-9_.-]{2,60}$/;

/** Field names of a template given as comma or line separated text (trimmed, unique, non-empty). */
export function parseTemplateFields(text: string): string[] {
  return [...new Set(text.split(/[,\n]/).map((field) => field.trim()).filter(Boolean))];
}

/** Fills `{{field}}` placeholders of the template body with the offer values (missing values stay visible). */
export function renderOfferBody(body: string, values: Record<string, unknown>): string {
  return body.replace(/\{\{\s*([^}\s]+)\s*\}\}/g, (match, field: string) => {
    const value = values[field];
    return value === undefined || value === null || value === '' ? match : String(value);
  });
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
  selector: 'app-recruitment-offers-page',
  template: `
    <app-admin-shell title="Penawaran Kerja" eyebrow="SDM · REKRUTMEN"
      description="Susun template surat penawaran, ajukan penawaran untuk kandidat, dan setujui penawaran yang diajukan rekan."
      [errorMessage]="errorMessage()" [successMessage]="successMessage()"
      (logout)="logout()" (dismissError)="errorMessage.set('')" (dismissSuccess)="successMessage.set('')">

      <section class="admin-section" aria-label="Ajukan penawaran">
        <h2 class="offer-title">Ajukan penawaran</h2>
        <div class="offer-grid">
          <label class="offer-field">Kandidat
            <select name="offerCandidate" [(ngModel)]="candidateId">
              <option value="">Pilih kandidat</option>
              @for (candidate of candidates(); track candidate.id) { <option [value]="candidate.id">{{ candidate.fullName }} · {{ candidate.email }} ({{ candidate.stage }})</option> }
            </select>
          </label>
          <label class="offer-field">Template
            <select name="offerTemplate" [ngModel]="templateId()" (ngModelChange)="selectTemplate($event)">
              <option value="">Tanpa template</option>
              @for (template of templates(); track template.id) { <option [value]="template.id">{{ template.name }}</option> }
            </select>
          </label>
        </div>
        <div class="offer-grid">
          @for (field of offerFields(); track field) {
            <label class="offer-field">{{ field }}<input [name]="'offerValue-' + field" [attr.data-offer-field]="field" [ngModel]="offerValues()[field] ?? ''" (ngModelChange)="setValue(field, $event)" /></label>
          }
          @if (!selectedTemplate()) {
            <label class="offer-field">Isian tambahan (nama field)
              <input name="offerExtraField" [(ngModel)]="extraField" placeholder="mis. gaji, tanggal_mulai" (keydown.enter)="addExtraField()" />
            </label>
            <div class="offer-inline"><button class="table-edit-button" type="button" (click)="addExtraField()">Tambah isian</button></div>
          }
        </div>
        @if (selectedTemplate()) {
          <pre class="offer-preview" aria-label="Pratinjau surat">{{ preview() }}</pre>
        }
        <div class="offer-actions">
          <button class="admin-primary-button" type="button" [disabled]="saving()" (click)="createOffer()">Ajukan untuk persetujuan</button>
        </div>
      </section>

      <section class="admin-section" aria-label="Daftar penawaran">
        <div class="offer-heading">
          <h2 class="offer-title">Daftar penawaran</h2>
          <label class="offer-field offer-filter">Status
            <select name="offerStatus" [ngModel]="statusFilter()" (ngModelChange)="filterStatus($event)">
              <option value="">Semua</option>
              @for (status of statuses; track status) { <option [value]="status">{{ statusLabel(status) }}</option> }
            </select>
          </label>
        </div>
        @if (loading()) { <div class="admin-empty">Memuat penawaran...</div> }
        @else if (!offers().length) { <div class="admin-empty">Belum ada penawaran.</div> }
        @else {
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>KANDIDAT</th><th>TEMPLATE</th><th>ISI</th><th>STATUS</th><th>DIAJUKAN</th><th>KEPUTUSAN</th><th></th></tr></thead>
            <tbody>
              @for (offer of offers(); track offer.id) {
                <tr>
                  <td><strong>{{ offer.candidate_name }}</strong><small class="offer-sub">{{ offer.candidate_email }}</small></td>
                  <td>{{ offer.template_name || '-' }}</td>
                  <td class="offer-data">@for (entry of entries(offer.offer_data); track entry[0]) { <span>{{ entry[0] }}: {{ entry[1] }}</span> } @empty { - }</td>
                  <td><span [class]="'offer-status ' + offer.status">{{ statusLabel(offer.status) }}</span></td>
                  <td>{{ offer.requested_by_name || '-' }}<small class="offer-sub">{{ offer.created_at | date: 'dd MMM yyyy' }}</small></td>
                  <td>{{ offer.decided_by_name || '-' }}@if (offer.decision_note) { <small class="offer-sub">{{ offer.decision_note }}</small> }</td>
                  <td>
                    @if (offer.status === 'pending_approval') {
                      <div class="offer-actions">
                        <input class="offer-note" [name]="'note-' + offer.id" [ngModel]="notes()[offer.id] ?? ''" (ngModelChange)="setNote(offer.id, $event)" placeholder="Catatan" aria-label="Catatan keputusan" />
                        <button class="table-edit-button" type="button" [disabled]="saving()" (click)="decide(offer, 'approved')">Setujui</button>
                        <button class="table-edit-button" type="button" [disabled]="saving()" (click)="decide(offer, 'declined')">Tolak</button>
                        <button class="table-edit-button" type="button" [disabled]="saving()" (click)="decide(offer, 'withdrawn')">Tarik</button>
                      </div>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table></div>
          <p class="offer-note-text">Penawaran hanya dapat disetujui oleh pengguna selain yang mengajukannya.</p>
        }
      </section>

      <section class="admin-section" aria-label="Template penawaran">
        <h2 class="offer-title">Template surat penawaran</h2>
        <div class="offer-grid">
          <label class="offer-field">Kode<input name="templateCode" [(ngModel)]="templateDraft.code" placeholder="OFFER-STAF" /></label>
          <label class="offer-field">Nama<input name="templateName" [(ngModel)]="templateDraft.name" /></label>
          <label class="offer-field">Isian (pisahkan dengan koma)<input name="templateFields" [(ngModel)]="templateDraft.fields" placeholder="jabatan, gaji, tanggal_mulai" /></label>
        </div>
        <label class="offer-field">Isi surat (tulis isian sebagai <code ngNonBindable>{{nama_isian}}</code>)
          <textarea name="templateBody" rows="6" [(ngModel)]="templateDraft.body"></textarea>
        </label>
        <div class="offer-actions"><button class="admin-primary-button" type="button" [disabled]="saving()" (click)="saveTemplate()">Simpan template</button></div>
        @if (templates().length) {
          <div class="admin-table-scroll"><table class="admin-table">
            <thead><tr><th>KODE</th><th>NAMA</th><th>ISIAN</th></tr></thead>
            <tbody>@for (template of templates(); track template.id) { <tr><td>{{ template.code }}</td><td>{{ template.name }}</td><td>{{ template.fields.join(', ') || '-' }}</td></tr> }</tbody>
          </table></div>
        }
      </section>
    </app-admin-shell>
  `,
  styles: `
    .offer-title { margin: 0 0 12px; font-size: 16px; }
    .offer-heading { display: flex; justify-content: space-between; align-items: end; gap: 12px; flex-wrap: wrap; }
    .offer-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 12px; }
    .offer-field { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: #536079; }
    .offer-field input, .offer-field select, .offer-field textarea, .offer-note { min-height: 36px; padding: 6px 8px; border: 1px solid #d7deea; border-radius: 6px; font: inherit; }
    .offer-filter select { min-width: 200px; }
    .offer-inline { display: flex; align-items: end; }
    .offer-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
    .offer-note { width: 140px; }
    .offer-sub, .offer-note-text { display: block; font-size: 12px; color: #6b768c; }
    .offer-data span { display: block; font-size: 12px; }
    .offer-preview { white-space: pre-wrap; padding: 12px; border: 1px dashed #d7deea; border-radius: 8px; background: #fafbfd; font: inherit; }
    .offer-status { padding: 2px 8px; border-radius: 999px; font-size: 12px; background: #eef1f6; white-space: nowrap; }
    .offer-status.pending_approval { background: #fef0c7; color: #b54708; }
    .offer-status.approved, .offer-status.accepted { background: #d1fadf; color: #027a48; }
    .offer-status.declined, .offer-status.withdrawn { background: #fee4e2; color: #b42318; }
  `,
})
export class RecruitmentOffersPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly governance = inject(HrisGovernanceApiService);
  private readonly hris = inject(HrisApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly statuses = Object.keys(OFFER_STATUS_LABELS) as HrisOfferStatus[];
  protected readonly templates = signal<HrisOfferTemplate[]>([]);
  protected readonly candidates = signal<HrisCandidate[]>([]);
  protected readonly offers = signal<HrisRecruitmentOffer[]>([]);
  protected readonly statusFilter = signal<HrisOfferStatus | ''>('pending_approval');
  protected readonly templateId = signal('');
  protected readonly offerValues = signal<Record<string, string>>({});
  protected readonly extraFields = signal<string[]>([]);
  protected readonly notes = signal<Record<string, string>>({});
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected candidateId = '';
  protected extraField = '';
  protected templateDraft = { code: '', name: '', fields: '', body: '' };
  protected readonly selectedTemplate = computed(() => this.templates().find((template) => template.id === this.templateId()) ?? null);
  protected readonly offerFields = computed(() => this.selectedTemplate()?.fields ?? this.extraFields());
  protected readonly preview = computed(() => renderOfferBody(this.selectedTemplate()?.body ?? '', this.offerValues()));

  ngOnInit(): void {
    this.loadTemplates();
    this.hris.getCandidates({ limit: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => this.candidates.set(page.data.filter((candidate) => candidate.stage !== 'rejected' && candidate.stage !== 'hired')),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Daftar kandidat tidak dapat dimuat.')),
    });
    this.loadOffers();
  }

  protected loadTemplates(): void {
    this.governance.offerTemplates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (templates) => this.templates.set(templates),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Template penawaran tidak dapat dimuat.')),
    });
  }

  protected loadOffers(): void {
    this.loading.set(true);
    this.governance.offers(this.statusFilter()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (offers) => { this.offers.set(offers); this.loading.set(false); },
      error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, 'Daftar penawaran tidak dapat dimuat.')); },
    });
  }

  protected filterStatus(status: HrisOfferStatus | ''): void { this.statusFilter.set(status); this.loadOffers(); }
  protected selectTemplate(id: string): void { this.templateId.set(id); this.offerValues.set({}); }
  protected setValue(field: string, value: string): void { this.offerValues.update((values) => ({ ...values, [field]: value })); }
  protected setNote(id: string, value: string): void { this.notes.update((notes) => ({ ...notes, [id]: value })); }
  protected addExtraField(): void {
    const field = this.extraField.trim();
    if (!field) return;
    this.extraFields.update((fields) => (fields.includes(field) ? fields : [...fields, field]));
    this.extraField = '';
  }

  protected createOffer(): void {
    if (!this.candidateId) { this.errorMessage.set('Pilih kandidat terlebih dahulu.'); return; }
    const values = this.offerValues();
    const missing = (this.selectedTemplate()?.fields ?? []).filter((field) => !String(values[field] ?? '').trim());
    if (missing.length) { this.errorMessage.set(`Lengkapi isian: ${missing.join(', ')}.`); return; }
    const offerData = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value));
    this.saving.set(true);
    this.governance.createOffer({ candidateId: this.candidateId, templateId: this.templateId() || null, offerData }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.successMessage.set('Penawaran diajukan dan menunggu persetujuan.');
        this.candidateId = '';
        this.offerValues.set({});
        this.statusFilter.set('pending_approval');
        this.loadOffers();
      },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, 'Penawaran tidak dapat diajukan.')); },
    });
  }

  protected decide(offer: HrisRecruitmentOffer, decision: 'approved' | 'declined' | 'withdrawn'): void {
    this.saving.set(true);
    this.governance.decideOffer(offer.id, decision, this.notes()[offer.id] ?? '').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.successMessage.set(`Penawaran untuk ${offer.candidate_name} ${this.statusLabel(decision).toLowerCase()}.`); this.loadOffers(); },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, 'Keputusan penawaran tidak dapat disimpan.')); },
    });
  }

  protected saveTemplate(): void {
    const draft = { code: this.templateDraft.code.trim(), name: this.templateDraft.name.trim(), body: this.templateDraft.body.trim(), fields: parseTemplateFields(this.templateDraft.fields) };
    if (!TEMPLATE_CODE.test(draft.code)) { this.errorMessage.set('Kode template 2–60 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.'); return; }
    if (!draft.name || !draft.body) { this.errorMessage.set('Nama dan isi template wajib diisi.'); return; }
    this.saving.set(true);
    this.governance.saveOfferTemplate(draft).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.successMessage.set(`Template ${draft.name} disimpan.`); this.templateDraft = { code: '', name: '', fields: '', body: '' }; this.loadTemplates(); },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, 'Template tidak dapat disimpan.')); },
    });
  }

  protected statusLabel(status: HrisOfferStatus): string { return OFFER_STATUS_LABELS[status] ?? status; }
  protected entries(data: Record<string, unknown>): Array<[string, unknown]> { return Object.entries(data ?? {}); }
  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
}
