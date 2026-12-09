import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { PosProductivityApiService } from '../../../../core/data-access/pos-productivity-api.service';
import {
  PosCashierReviewSchedule, PosCheckoutAudit, PosCommissionCredit, PosCommissionRule, PosHourlyTarget,
  PosLogbookEntry, PosPrivateCoaching, PosProcedureTemplate, PosReviewTask, PosTrainingCompletion,
  PosShiftChecklistCompliance, PosShiftChecklistPhase, PosShiftChecklistTemplate, PosTrainingGate,
} from '../../../../shared/models/pos-productivity.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
  selector: 'app-pos-productivity-page',
  template: `
    <app-admin-shell title="Produktivitas staf POS"
      description="Target per jam, komisi, logbook, review privat, audit checkout, dan pelatihan."
      [errorMessage]="errorMessage()" (logout)="logout()" (dismissError)="errorMessage.set('')">
      @if (successMessage()) { <p class="success" role="status">{{ successMessage() }}</p> }

      <section class="admin-section">
        <h2>Target penjualan cabang per jam</h2>
        <form class="form-grid" (ngSubmit)="saveTarget()">
          <label>Cabang UUID<input name="targetBranch" required [(ngModel)]="targetDraft.branchId"></label>
          <label>Tanggal<input name="targetDate" required type="date" [(ngModel)]="targetDraft.targetDate"></label>
          <label>Jam<input name="targetHour" required type="number" min="0" max="23" [(ngModel)]="targetDraft.hourOfDay"></label>
          <label>Target<input name="targetAmount" required type="number" min="0" step="0.01" [(ngModel)]="targetDraft.targetAmount"></label>
          <button type="submit" [disabled]="busy()">Simpan target jam</button>
          <button type="button" (click)="loadTargets()">Muat target</button>
        </form>
        <div class="table-wrap"><table class="admin-table"><thead><tr><th>Tanggal/jam</th><th>Cabang</th><th>Target</th><th>Aktual</th><th>Capaian</th></tr></thead>
          <tbody>@for (target of targets(); track target.id) {
            <tr><td>{{ target.targetDate | date:'mediumDate' }} · {{ target.hourOfDay }}:00</td><td>{{ target.branchName || target.branchId }}</td>
              <td>{{ formatMoney(target.targetAmount) }}</td><td>{{ formatMoney(target.actualAmount) }}</td>
              <td>{{ target.attainmentPercent === null ? '—' : target.attainmentPercent + '%' }}</td></tr>
          } @empty { <tr><td colspan="5">Belum ada target pada cakupan akun ini.</td></tr> }</tbody>
        </table></div>
      </section>

      <section class="admin-section">
        <h2>Aturan komisi dan pembagian kredit</h2>
        <form class="form-grid" (ngSubmit)="createCommissionRule()">
          <label>Nama aturan<input name="ruleName" required [(ngModel)]="ruleDraft.name"></label>
          <label>Cabang UUID (kosong = semua)<input name="ruleBranch" [(ngModel)]="ruleDraft.branchId"></label>
          <label>Persentase<input name="ruleRate" required type="number" min="0" max="100" step="0.0001" [(ngModel)]="ruleDraft.ratePercent"></label>
          <label>Berlaku mulai<input name="ruleFrom" required type="date" [(ngModel)]="ruleDraft.effectiveFrom"></label>
          <label>Sampai tanggal<input name="ruleTo" type="date" [(ngModel)]="ruleDraft.effectiveTo"></label>
          <button type="submit" [disabled]="busy()">Buat aturan</button>
        </form>
        <form class="form-grid" (ngSubmit)="calculateCommission()">
          <label>ID penjualan selesai<input name="saleCommissionId" required [(ngModel)]="commissionDraft.saleId"></label>
          <label>Kredit staf (UUID=%, pisahkan koma)<input name="commissionShares" required [(ngModel)]="commissionDraft.shares"></label>
          <button type="submit" [disabled]="busy()">Hitung komisi bersama</button>
          <button type="button" (click)="loadCommissions()">Muat komisi saya</button>
        </form>
        <ul class="compact-list">@for (rule of commissionRules(); track rule.id) {
          <li>{{ rule.name }} · {{ rule.ratePercent }}% · {{ rule.branchId || 'semua cabang' }} · {{ rule.active ? 'aktif' : 'nonaktif' }}</li>
        }</ul>
        <div class="table-wrap"><table class="admin-table"><thead><tr><th>Staf</th><th>Penjualan</th><th>Porsi</th><th>Komisi</th><th>Waktu</th></tr></thead>
          <tbody>@for (credit of commissionCredits(); track credit.id) {
            <tr><td>{{ credit.staffName || credit.userId }}</td><td>{{ credit.saleId }}</td><td>{{ credit.sharePercent }}%</td>
              <td>{{ formatMoney(credit.commissionAmount) }}</td><td>{{ credit.calculatedAt | date:'short' }}</td></tr>
          } @empty { <tr><td colspan="5">Belum ada komisi dalam cakupan akun ini.</td></tr> }</tbody>
        </table></div>
      </section>

      <section class="admin-section">
        <h2>Logbook register</h2>
        <form class="form-grid" (ngSubmit)="createLogbook()">
          <label>Cabang UUID<input name="logBranch" required [(ngModel)]="logDraft.branchId"></label>
          <label>Register UUID (opsional)<input name="logRegister" [(ngModel)]="logDraft.registerId"></label>
          <label>Jenis<input name="logType" required [(ngModel)]="logDraft.entryType"></label>
          <label>Tingkat<select name="logSeverity" [(ngModel)]="logDraft.severity"><option value="normal">Normal</option><option value="attention">Perhatian</option><option value="urgent">Urgent</option></select></label>
          <label>Catatan<input name="logNote" required maxlength="2000" [(ngModel)]="logDraft.note"></label>
          <label>Referensi<input name="logReference" [(ngModel)]="logDraft.reference"></label>
          <button type="submit" [disabled]="busy()">Catat log</button>
        </form>
        <ul class="compact-list">@for (entry of logbook(); track entry.id) {
          <li><b>{{ entry.severity }} · {{ entry.entryType }}</b> · {{ entry.branchName || entry.branchId }} · {{ entry.createdAt | date:'short' }} · {{ entry.note }}</li>
        } @empty { <li>Belum ada catatan logbook.</li> }</ul>
      </section>

      <section class="admin-section">
        <h2>Antrean tugas supervisor</h2>
        <form class="form-grid" (ngSubmit)="createReviewTask()">
          <label>Cabang UUID<input name="taskBranch" required [(ngModel)]="taskDraft.branchId"></label>
          <label>Jenis<input name="taskType" required [(ngModel)]="taskDraft.taskType"></label>
          <label>Judul<input name="taskTitle" required [(ngModel)]="taskDraft.title"></label>
          <label>Staf terkait UUID<input name="taskSubject" [(ngModel)]="taskDraft.subjectUserId"></label>
          <label>Assignee UUID<input name="taskAssignee" [(ngModel)]="taskDraft.assignedTo"></label>
          <button type="submit" [disabled]="busy()">Buat tugas</button>
        </form>
        <div class="table-wrap"><table class="admin-table"><thead><tr><th>Tugas</th><th>Staf</th><th>Jatuh tempo</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>@for (task of reviewTasks(); track task.id) {
            <tr><td>{{ task.title }} · {{ task.taskType }}</td><td>{{ task.subjectName || task.subjectUserId || '—' }}</td>
              <td>{{ task.dueAt | date:'short' }}</td><td>{{ task.status }}</td><td>
                @if (task.status === 'open' || task.status === 'in_review') {
                  <button type="button" (click)="decideTask(task, 'completed')">Selesai</button>
                  <button type="button" (click)="decideTask(task, 'dismissed')">Tutup</button>
                }
              </td></tr>
          } @empty { <tr><td colspan="5">Tidak ada tugas pada cakupan akun ini.</td></tr> }</tbody>
        </table></div>
      </section>

      <section class="admin-section private-section">
        <h2>Coaching kasir privat</h2>
        <p>Catatan hanya terlihat oleh penulis dan kasir yang dituju.</p>
        <form class="form-grid" (ngSubmit)="createCoaching()">
          <label>Cabang UUID<input name="coachBranch" required [(ngModel)]="coachDraft.branchId"></label>
          <label>Kasir UUID<input name="coachCashier" required [(ngModel)]="coachDraft.cashierId"></label>
          <label>Topik<input name="coachSubject" required [(ngModel)]="coachDraft.subject"></label>
          <label>Catatan privat<textarea name="coachNote" required rows="3" [(ngModel)]="coachDraft.privateNote"></textarea></label>
          <button type="submit" [disabled]="busy()">Simpan coaching</button>
        </form>
        <ul class="compact-list">@for (note of coaching(); track note.id) {
          <li><b>{{ note.subject }}</b> · {{ note.cashierName || note.cashierId }} · {{ note.createdAt | date:'short' }}<br>{{ note.privateNote }}</li>
        } @empty { <li>Tidak ada catatan coaching yang dapat dilihat akun ini.</li> }</ul>
      </section>

      <section class="admin-section">
        <h2>Template prosedur toko</h2>
        <form class="form-grid" (ngSubmit)="createTemplate()">
          <label>Kode<input name="templateCode" required [(ngModel)]="templateDraft.code"></label>
          <label>Judul<input name="templateTitle" required [(ngModel)]="templateDraft.title"></label>
          <label>Kategori<input name="templateCategory" required [(ngModel)]="templateDraft.category"></label>
          <label>Cabang UUID (kosong = global)<input name="templateBranch" [(ngModel)]="templateDraft.branchId"></label>
          <label>Langkah (satu per baris)<textarea name="templateSteps" required rows="3" [(ngModel)]="templateDraft.steps"></textarea></label>
          <button type="submit" [disabled]="busy()">Simpan template</button>
        </form>
        <ul class="compact-list">@for (template of procedureTemplates(); track template.id) {
          <li><b>{{ template.title }}</b> ({{ template.code }}) · {{ template.category }}<ol>@for (step of template.steps; track $index) { <li>{{ step }}</li> }</ol></li>
        } @empty { <li>Belum ada template prosedur.</li> }</ul>
      </section>

      <section class="admin-section">
        <h2>Audit kepatuhan checkout berbasis sampel</h2>
        <form class="form-grid" (ngSubmit)="sampleAudits()">
          <label>Cabang UUID<input name="auditBranch" required [(ngModel)]="auditDraft.branchId"></label>
          <label>Dari<input name="auditFrom" required type="datetime-local" [(ngModel)]="auditDraft.from"></label>
          <label>Sampai<input name="auditTo" required type="datetime-local" [(ngModel)]="auditDraft.to"></label>
          <label>Probabilitas (0-1)<input name="auditRate" required type="number" min="0.0001" max="1" step="0.0001" [(ngModel)]="auditDraft.samplingRate"></label>
          <button type="submit" [disabled]="busy()">Ambil sampel</button>
        </form>
        <div class="table-wrap"><table class="admin-table"><thead><tr><th>Kasir</th><th>Transaksi</th><th>Nominal</th><th>Status</th><th>Sampling</th><th>Aksi</th></tr></thead>
          <tbody>@for (audit of checkoutAudits(); track audit.id) {
            <tr><td>{{ audit.cashierName || audit.cashierId }}</td><td>{{ audit.saleId }}</td><td>{{ formatMoney(audit.saleTotal) }}</td>
              <td>{{ audit.status }}</td><td>{{ audit.samplingRate }}</td><td>
                @if (audit.status === 'pending') { <button type="button" (click)="reviewAudit(audit, 'passed')">Lulus</button><button type="button" (click)="reviewAudit(audit, 'failed')">Temuan</button> }
              </td></tr>
          } @empty { <tr><td colspan="6">Belum ada audit sampel.</td></tr> }</tbody>
        </table></div>
      </section>

      <section class="admin-section">
        <h2>Jadwal review kasir</h2>
        <form class="form-grid" (ngSubmit)="saveSchedule()">
          <label>Cabang UUID<input name="scheduleBranch" required [(ngModel)]="scheduleDraft.branchId"></label>
          <label>Kasir UUID<input name="scheduleCashier" required [(ngModel)]="scheduleDraft.cashierId"></label>
          <label>Reviewer UUID<input name="scheduleReviewer" required [(ngModel)]="scheduleDraft.reviewerId"></label>
          <label>Tanggal review<input name="scheduleDate" required type="date" [(ngModel)]="scheduleDraft.reviewDate"></label>
          <label>Jenis review<input name="scheduleType" [(ngModel)]="scheduleDraft.reviewType"></label>
          <button type="submit" [disabled]="busy()">Jadwalkan</button>
        </form>
        <ul class="compact-list">@for (schedule of reviewSchedules(); track schedule.id) {
          <li>{{ schedule.reviewDate | date:'mediumDate' }} · {{ schedule.cashierName || schedule.cashierId }} · reviewer {{ schedule.reviewerName || schedule.reviewerId }} · {{ schedule.status }}</li>
        } @empty { <li>Belum ada jadwal review.</li> }</ul>
      </section>

      <section class="admin-section">
        <h2>Checklist pembukaan / penutupan shift</h2>
        <p>Template berversi. Satu baris item: <code>key | label | required</code> atau <code>key | label | optional</code>.</p>
        <form class="form-grid" (ngSubmit)="createShiftChecklistTemplate()">
          <label>Cabang UUID (kosong = semua)<input name="shiftChecklistBranch" [(ngModel)]="shiftChecklistDraft.branchId"></label>
          <label>Fase<select name="shiftChecklistPhase" [(ngModel)]="shiftChecklistDraft.phase">
            <option value="opening">Pembukaan</option><option value="closing">Penutupan</option>
          </select></label>
          <label>Kode<input name="shiftChecklistCode" required [(ngModel)]="shiftChecklistDraft.code"></label>
          <label>Judul<input name="shiftChecklistTitle" required [(ngModel)]="shiftChecklistDraft.title"></label>
          <label>Item checklist<textarea name="shiftChecklistItems" required rows="5" [(ngModel)]="shiftChecklistDraft.items"></textarea></label>
          <button type="submit" [disabled]="busy()">Buat template</button>
        </form>
        <ul class="compact-list">@for (template of shiftChecklistTemplates(); track template.id) {
          <li><b>{{ template.title }}</b> · {{ template.phase }} · v{{ template.version }} · {{ template.branchId || 'semua cabang' }}
            <ol>@for (item of template.items; track item.key) { <li>{{ item.label }} {{ item.required ? '(wajib)' : '(opsional)' }}</li> }</ol>
          </li>
        } @empty { <li>Belum ada template checklist aktif.</li> }</ul>

        <h3>Catat checklist pada shift kasir</h3>
        <p>Format hasil: <code>item-key=true</code> atau <code>item-key=false:catatan</code>, pisahkan item dengan titik koma.</p>
        <form class="form-grid" (ngSubmit)="completeShiftChecklist()">
          <label>Cashier shift UUID<input name="checklistShiftId" required [(ngModel)]="shiftCompletionDraft.shiftId"></label>
          <label>Template<select name="checklistTemplateId" required [(ngModel)]="shiftCompletionDraft.templateId">
            <option value="">Pilih template</option>
            @for (template of shiftChecklistTemplates(); track template.id) {
              <option [value]="template.id">{{ template.phase }} · {{ template.title }} · v{{ template.version }}</option>
            }
          </select></label>
          <label>Hasil setiap item<textarea name="checklistResults" required rows="4" [(ngModel)]="shiftCompletionDraft.items"></textarea></label>
          <button type="submit" [disabled]="busy()">Simpan checklist shift</button>
        </form>
        @if (shiftChecklistResult()) { <p class="success" role="status">{{ shiftChecklistResult() }}</p> }

        <h3>Compliance menurut cabang dan tanggal</h3>
        <form class="form-grid" (ngSubmit)="loadShiftChecklistCompliance()">
          <label>Cabang UUID (kosong = semua)<input name="complianceBranch" [(ngModel)]="shiftComplianceDraft.branchId"></label>
          <label>Fase<select name="compliancePhase" [(ngModel)]="shiftComplianceDraft.phase">
            <option value="">Semua fase</option><option value="opening">Pembukaan</option><option value="closing">Penutupan</option>
          </select></label>
          <label>Dari tanggal<input name="complianceFrom" required type="date" [(ngModel)]="shiftComplianceDraft.from"></label>
          <label>Sampai tanggal<input name="complianceTo" required type="date" [(ngModel)]="shiftComplianceDraft.to"></label>
          <button type="submit">Muat laporan</button>
        </form>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Tanggal</th><th>Cabang</th><th>Fase</th><th>Shift tercakup</th><th>Checklist tercatat</th><th>Item wajib selesai</th><th>Shift patuh</th><th>Kepatuhan</th></tr></thead>
          <tbody>@for (row of shiftChecklistCompliance(); track row.branchId + row.reportDate + row.phase) {
            <tr><td>{{ row.reportDate | date:'mediumDate' }}</td><td>{{ row.branchName }}</td><td>{{ row.phase }}</td>
              <td>{{ row.coveredShifts }} / {{ row.shiftCount }}</td><td>{{ row.checklistCount }}</td>
              <td>{{ row.completedRequiredItems }} / {{ row.requiredItems }}</td><td>{{ row.compliantShifts }} / {{ row.coveredShifts }}</td>
              <td>{{ row.compliancePercent === null ? '—' : row.compliancePercent + '%' }}</td></tr>
          } @empty { <tr><td colspan="8">Belum ada data shift untuk rentang tanggal ini.</td></tr> }</tbody>
        </table></div>
      </section>

      <section class="admin-section">
        <h2>Gate pelatihan untuk izin POS</h2>
        <form class="form-grid" (ngSubmit)="saveGate()">
          <label>Kunci izin POS<input name="gatePermission" required [(ngModel)]="gateDraft.permissionKey"></label>
          <label>Kunci pelatihan<input name="gateTraining" required [(ngModel)]="gateDraft.trainingKey"></label>
          <label>Nama pelatihan<input name="gateTitle" required [(ngModel)]="gateDraft.title"></label>
          <button type="submit" [disabled]="busy()">Simpan gate</button>
        </form>
        <ul class="compact-list">@for (gate of trainingGates(); track gate.permissionKey) {
          <li>{{ gate.permissionKey }} ← {{ gate.title }} [{{ gate.trainingKey }}] · {{ gate.active ? 'aktif' : 'nonaktif' }}</li>
        }</ul>
        <form class="form-grid" (ngSubmit)="completeTraining()">
          <label>Staf UUID<input name="completionUser" required [(ngModel)]="completionDraft.userId"></label>
          <label>Kunci pelatihan<input name="completionTraining" required [(ngModel)]="completionDraft.trainingKey"></label>
          <label>Catatan<input name="completionNote" [(ngModel)]="completionDraft.note"></label>
          <button type="submit" [disabled]="busy()">Catat penyelesaian</button>
        </form>
        <ul class="compact-list">@for (completion of trainingCompletions(); track completion.id) {
          <li>{{ completion.userName || completion.userId }} · {{ completion.trainingKey }} · {{ completion.completedAt | date:'short' }} · berlaku sampai {{ completion.expiresAt | date:'mediumDate' }}</li>
        } @empty { <li>Belum ada pelatihan selesai.</li> }</ul>
      </section>
    </app-admin-shell>
  `,
  styles: [`
    .admin-section { margin-bottom: 20px; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin: 14px 0; }
    .form-grid label { display: grid; gap: 5px; font-size: 13px; }
    .form-grid input, .form-grid select, .form-grid textarea { min-width: 0; padding: 9px; border: 1px solid #dce1ec; border-radius: 7px; font: inherit; }
    .form-grid button, .admin-table button { padding: 8px 12px; border: 1px solid #dce1ec; border-radius: 7px; background: #fff; cursor: pointer; }
    .form-grid button[type=submit] { background: #5b4dcc; color: white; }
    .table-wrap { overflow-x: auto; margin: 12px 0; }
    .compact-list { display: grid; gap: 8px; padding-left: 20px; }
    .success { padding: 12px; background: #eaf8f0; color: #236a42; border-radius: 8px; }
    .private-section { border-inline-start: 4px solid #7157d9; padding-inline-start: 14px; }
  `],
})
export class PosProductivityPage implements OnInit {
  private readonly api = inject(PosProductivityApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly targets = signal<PosHourlyTarget[]>([]);
  protected readonly commissionRules = signal<PosCommissionRule[]>([]);
  protected readonly commissionCredits = signal<PosCommissionCredit[]>([]);
  protected readonly logbook = signal<PosLogbookEntry[]>([]);
  protected readonly reviewTasks = signal<PosReviewTask[]>([]);
  protected readonly coaching = signal<PosPrivateCoaching[]>([]);
  protected readonly procedureTemplates = signal<PosProcedureTemplate[]>([]);
  protected readonly checkoutAudits = signal<PosCheckoutAudit[]>([]);
  protected readonly reviewSchedules = signal<PosCashierReviewSchedule[]>([]);
  protected readonly shiftChecklistTemplates = signal<PosShiftChecklistTemplate[]>([]);
  protected readonly shiftChecklistCompliance = signal<PosShiftChecklistCompliance[]>([]);
  protected readonly shiftChecklistResult = signal('');
  protected readonly trainingGates = signal<PosTrainingGate[]>([]);
  protected readonly trainingCompletions = signal<PosTrainingCompletion[]>([]);
  protected readonly busy = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly formatMoney = formatMoney;

  protected targetDraft = { branchId: '', targetDate: new Date().toISOString().slice(0, 10), hourOfDay: new Date().getHours(), targetAmount: 0 };
  protected ruleDraft = { name: '', branchId: '', ratePercent: 1, effectiveFrom: new Date().toISOString().slice(0, 10), effectiveTo: '' };
  protected commissionDraft = { saleId: '', shares: '' };
  protected logDraft = { branchId: '', registerId: '', entryType: 'operational_note', severity: 'normal' as 'normal' | 'attention' | 'urgent', note: '', reference: '' };
  protected taskDraft = { branchId: '', taskType: 'cashier_review', title: '', subjectUserId: '', assignedTo: '' };
  protected coachDraft = { branchId: '', cashierId: '', subject: '', privateNote: '' };
  protected templateDraft = { branchId: '', code: '', title: '', category: 'checkout', steps: '' };
  protected auditDraft = { branchId: '', from: '', to: '', samplingRate: 0.1 };
  protected scheduleDraft = { branchId: '', cashierId: '', reviewerId: '', reviewDate: new Date().toISOString().slice(0, 10), reviewType: 'routine' };
  protected shiftChecklistDraft = { branchId: '', phase: 'opening' as PosShiftChecklistPhase, code: '', title: '', items: '' };
  protected shiftCompletionDraft = { shiftId: '', templateId: '', items: '' };
  protected shiftComplianceDraft = {
    branchId: '',
    phase: '' as '' | PosShiftChecklistPhase,
    from: new Date().toISOString().slice(0, 10),
    to: new Date().toISOString().slice(0, 10),
  };
  protected gateDraft = { permissionKey: '', trainingKey: '', title: '', active: true };
  protected completionDraft = { userId: '', trainingKey: '', note: '' };

  ngOnInit(): void {
    this.loadAll();
  }

  protected saveTarget(): void {
    this.run(() => this.api.saveTargets({
      branchId: this.targetDraft.branchId,
      targetDate: this.targetDraft.targetDate,
      hours: [{ hourOfDay: this.targetDraft.hourOfDay, targetAmount: this.targetDraft.targetAmount }],
    }), 'Target per jam tersimpan.', () => this.loadTargets());
  }

  protected createCommissionRule(): void {
    this.run(() => this.api.createCommissionRule({
      ...this.ruleDraft,
      branchId: this.ruleDraft.branchId || null,
      effectiveTo: this.ruleDraft.effectiveTo || null,
      active: true,
    }), 'Aturan komisi dibuat.', () => this.loadCommissions());
  }

  protected calculateCommission(): void {
    try {
      const allocations = this.commissionDraft.shares.split(',').filter(Boolean).map((part) => {
        const [userId, share] = part.split('=').map((value) => value.trim());
        return { userId, sharePercent: Number(share) };
      });
      this.run(() => this.api.calculateCommission({ saleId: this.commissionDraft.saleId, allocations }),
        'Komisi selesai dihitung dan dibagi.', () => this.loadCommissions());
    } catch {
      this.errorMessage.set('Format staf komisi harus UUID=persen, dipisahkan koma.');
    }
  }

  protected createLogbook(): void {
    this.run(() => this.api.createLogbook({
      ...this.logDraft,
      registerId: this.logDraft.registerId || null,
      reference: this.logDraft.reference || null,
    }), 'Catatan logbook disimpan.', () => this.loadLogbook());
  }

  protected createReviewTask(): void {
    this.run(() => this.api.createReviewTask({
      ...this.taskDraft,
      details: null,
      subjectUserId: this.taskDraft.subjectUserId || null,
      assignedTo: this.taskDraft.assignedTo || null,
      dueAt: null,
    }), 'Tugas review ditambahkan.', () => this.loadTasks());
  }

  protected decideTask(task: PosReviewTask, status: 'completed' | 'dismissed'): void {
    const note = window.prompt('Catatan keputusan wajib:');
    if (!note?.trim()) return;
    this.run(() => this.api.decideReviewTask(task.id, status, note.trim()), 'Status tugas diperbarui.', () => this.loadTasks());
  }

  protected createCoaching(): void {
    this.run(() => this.api.createCoaching({ ...this.coachDraft, followUpAt: null }),
      'Catatan coaching privat disimpan.', () => this.loadCoaching());
  }

  protected createTemplate(): void {
    this.run(() => this.api.createProcedureTemplate({
      ...this.templateDraft,
      branchId: this.templateDraft.branchId || null,
      steps: this.templateDraft.steps.split(/\r?\n/).map((step) => step.trim()).filter(Boolean),
      active: true,
    }), 'Template prosedur disimpan.', () => this.loadTemplates());
  }

  protected sampleAudits(): void {
    this.run(() => this.api.sampleCheckoutAudits({
      branchId: this.auditDraft.branchId,
      from: new Date(this.auditDraft.from).toISOString(),
      to: new Date(this.auditDraft.to).toISOString(),
      samplingRate: this.auditDraft.samplingRate,
      limit: 20,
    }), 'Sampel audit dibuat.', () => this.loadAudits());
  }

  protected reviewAudit(audit: PosCheckoutAudit, status: 'passed' | 'failed'): void {
    const rawChecklist = window.prompt('Checklist; format Nama=pass atau Nama=fail:catatan, pisahkan dengan titik koma:');
    if (!rawChecklist?.trim()) return;
    const checklist = rawChecklist.split(';').map((entry) => {
      const [item, result = ''] = entry.split('=').map((value) => value.trim());
      const [state, ...notes] = result.split(':');
      return { item, passed: state === 'pass', note: notes.join(':') || null, valid: Boolean(item) && ['pass', 'fail'].includes(state) };
    });
    if (checklist.some((item) => !item.valid)) {
      this.errorMessage.set('Checklist gunakan format Nama=pass atau Nama=fail:catatan.');
      return;
    }
    const findings = status === 'failed'
      ? window.prompt('Jelaskan temuan audit:') || ''
      : '';
    this.run(() => this.api.reviewCheckoutAudit(audit.id, {
      status,
      checklist: checklist.map(({ item, passed, note }) => ({ item, passed, note })),
      findings,
    }), 'Hasil audit disimpan.', () => this.loadAudits());
  }

  protected saveSchedule(): void {
    this.run(() => this.api.saveReviewSchedule({
      ...this.scheduleDraft,
      notes: null,
      status: 'scheduled',
    }), 'Jadwal review kasir disimpan.', () => this.loadSchedules());
  }

  protected createShiftChecklistTemplate(): void {
    const items = this.shiftChecklistDraft.items.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
      const [key, label, required = 'required'] = line.split('|').map((part) => part.trim());
      return { key, label, required: required.toLowerCase() !== 'optional', valid: ['required', 'optional'].includes(required.toLowerCase()) && Boolean(key) && Boolean(label) };
    });
    if (!items.length || items.some((item) => !item.valid)) {
      this.errorMessage.set('Setiap item harus menggunakan format key | label | required/optional.');
      return;
    }
    this.run(() => this.api.createShiftChecklistTemplate({
      branchId: this.shiftChecklistDraft.branchId || null,
      phase: this.shiftChecklistDraft.phase,
      code: this.shiftChecklistDraft.code,
      title: this.shiftChecklistDraft.title,
      items: items.map(({ key, label, required }) => ({ key, label, required })),
      active: true,
    }), 'Template checklist tersimpan.', () => this.loadShiftChecklistTemplates());
  }

  protected completeShiftChecklist(): void {
    const items = this.shiftCompletionDraft.items.split(';').filter((entry) => entry.trim()).map((entry) => {
      const [itemKey, value = ''] = entry.split('=').map((part) => part.trim());
      const [result, ...notes] = value.split(':');
      const completed = result === 'true';
      return { itemKey, completed, note: notes.join(':') || null, valid: Boolean(itemKey) && ['true', 'false'].includes(result) };
    });
    if (!items.length || items.some((item) => !item.valid)) {
      this.errorMessage.set('Hasil item harus menggunakan format item-key=true/false[:catatan].');
      return;
    }
    this.run(() => this.api.completeShiftChecklist(this.shiftCompletionDraft.shiftId, {
      templateId: this.shiftCompletionDraft.templateId,
      items: items.map(({ itemKey, completed, note }) => ({ itemKey, completed, note })),
    }), 'Checklist pembukaan/penutupan shift dicatat.', (result) => {
      this.shiftChecklistResult.set(`${result.completedItems}/${result.totalItems} item selesai (${result.phase}, shift ${result.shiftId}).`);
      this.loadShiftChecklistCompliance();
    });
  }

  protected loadShiftChecklistCompliance(): void {
    this.api.getShiftChecklistCompliance({
      branchId: this.shiftComplianceDraft.branchId || undefined,
      phase: this.shiftComplianceDraft.phase || undefined,
      from: this.shiftComplianceDraft.from,
      to: this.shiftComplianceDraft.to,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.shiftChecklistCompliance.set(data),
      error: (error: unknown) => this.fail(error, 'Laporan checklist shift gagal dimuat.'),
    });
  }

  protected saveGate(): void {
    this.run(() => this.api.saveTrainingGate(this.gateDraft), 'Gate pelatihan diperbarui.', () => this.loadTraining());
  }

  protected completeTraining(): void {
    this.run(() => this.api.recordTrainingCompletion(this.completionDraft), 'Penyelesaian pelatihan dicatat.', () => this.loadTraining());
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected loadTargets(): void {
    this.api.listTargets(this.targetDraft.branchId ? { branchId: this.targetDraft.branchId } : {})
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (data) => this.targets.set(data), error: (error: unknown) => this.fail(error, 'Target gagal dimuat.'),
      });
  }

  protected loadCommissions(): void {
    this.api.listCommissionRules().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.commissionRules.set(data), error: (error: unknown) => this.fail(error, 'Aturan komisi gagal dimuat.'),
    });
    this.api.listCommissionCredits().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.commissionCredits.set(data), error: (error: unknown) => this.fail(error, 'Komisi gagal dimuat.'),
    });
  }

  private loadAll(): void {
    this.loadTargets();
    this.loadCommissions();
    this.loadLogbook();
    this.loadTasks();
    this.loadCoaching();
    this.loadTemplates();
    this.loadAudits();
    this.loadSchedules();
    this.loadShiftChecklistTemplates();
    this.loadTraining();
  }

  private loadLogbook(): void {
    this.api.listLogbook().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.logbook.set(data), error: (error: unknown) => this.fail(error, 'Logbook gagal dimuat.'),
    });
  }

  private loadTasks(): void {
    this.api.listReviewTasks().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.reviewTasks.set(data), error: (error: unknown) => this.fail(error, 'Antrean review gagal dimuat.'),
    });
  }

  private loadCoaching(): void {
    this.api.listCoaching().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.coaching.set(data), error: (error: unknown) => this.fail(error, 'Coaching gagal dimuat.'),
    });
  }

  private loadTemplates(): void {
    this.api.listProcedureTemplates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.procedureTemplates.set(data), error: (error: unknown) => this.fail(error, 'Template prosedur gagal dimuat.'),
    });
  }

  private loadAudits(): void {
    this.api.listCheckoutAudits().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.checkoutAudits.set(data), error: (error: unknown) => this.fail(error, 'Audit checkout gagal dimuat.'),
    });
  }

  private loadSchedules(): void {
    this.api.listReviewSchedules().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.reviewSchedules.set(data), error: (error: unknown) => this.fail(error, 'Jadwal review gagal dimuat.'),
    });
  }

  private loadShiftChecklistTemplates(): void {
    this.api.listShiftChecklistTemplates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.shiftChecklistTemplates.set(data),
      error: (error: unknown) => this.fail(error, 'Template checklist shift gagal dimuat.'),
    });
  }

  private loadTraining(): void {
    this.api.listTrainingGates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.trainingGates.set(data), error: (error: unknown) => this.fail(error, 'Gate pelatihan gagal dimuat.'),
    });
    this.api.listTrainingCompletions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.trainingCompletions.set(data), error: (error: unknown) => this.fail(error, 'Data pelatihan gagal dimuat.'),
    });
  }

  private run<T>(operation: () => Observable<T>, success: string, after: (result: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.errorMessage.set('');
    operation().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.successMessage.set(success);
        after(result);
      },
      error: (error: unknown) => this.fail(error, 'Operasi gagal.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.busy.set(false);
    this.errorMessage.set(apiErrorMessage(error, fallback));
  }
}
