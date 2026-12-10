import { DatePipe, JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { PosServiceOrdersApiService } from '../../../core/data-access/pos-service-orders-api.service';
import { BranchSelectionService } from '../../../core/state/branch-selection.service';
import {
  PosLayaway,
  PosRental,
  PosServiceInstructionTemplate,
  PosServiceTicket,
  PosServiceTicketStep,
  PosSpecialOrder,
  ServiceStepStatus,
  ServiceTicketStatus,
  SpecialOrderStatus,
} from '../../../shared/models/pos-service-orders.models';
import { UiAdminShell } from '../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../shared/utils/api-error-message';
import { formatMoney } from '../../../shared/utils/format-money';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, JsonPipe, FormsModule, UiAdminShell],
  selector: 'app-pos-service-orders-page',
  template: `
    <app-admin-shell title="Servis, rental, layaway & pesanan khusus"
      description="Kelola antrean servis internal, penyewaan, reservasi stok layaway, dan pesanan ke vendor."
      [errorMessage]="errorMessage()" (logout)="logout()" (dismissError)="errorMessage.set('')">
      @if (successMessage()) { <p class="success-message" role="status">{{ successMessage() }}</p> }

      <section class="admin-section order-section">
        <h2>Tiket servis internal</h2>
        <h3>Template instruksi berulang</h3>
        <form class="order-form" (ngSubmit)="saveInstructionTemplate()">
          <label>Kode<input name="instructionTemplateCode" required maxlength="40" [(ngModel)]="templateDraft.code"></label>
          <label>Nama pekerjaan<input name="instructionTemplateName" required maxlength="160" [(ngModel)]="templateDraft.name"></label>
          <label class="wide">Deskripsi<input name="instructionTemplateDescription" maxlength="1000" [(ngModel)]="templateDraft.description"></label>
          <label class="wide">Langkah template (satu per baris: Komponen | pekerjaan | offset jam opsional)
            <textarea name="instructionTemplateSteps" rows="3" required [(ngModel)]="templateDraft.stepsText"></textarea></label>
          <button type="submit" [disabled]="busy()">{{ editingTemplateId() ? 'Simpan template' : 'Buat template' }}</button>
          @if (editingTemplateId()) { <button type="button" (click)="cancelTemplateEdit()">Batal edit</button> }
        </form>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Template</th><th>Instruksi komponen</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>@for (template of instructionTemplates(); track template.id) {
            <tr><td><strong>{{ template.name }}</strong> · {{ template.code }}<br>{{ template.description }}</td>
              <td>@for (step of template.steps; track step.position ?? step.id) {
                {{ step.componentName }} · {{ step.workDescription }}
                @if (step.dueOffsetHours !== null) { ({{ step.dueOffsetHours }} jam) }<br>
              }</td><td>{{ template.active ? 'Aktif' : 'Nonaktif' }}</td>
              <td><button type="button" (click)="editInstructionTemplate(template)">Edit</button>
                <button type="button" (click)="toggleInstructionTemplate(template)">{{ template.active ? 'Nonaktifkan' : 'Aktifkan' }}</button></td></tr>
          } @empty { <tr><td colspan="4">Belum ada template instruksi.</td></tr> }</tbody>
        </table></div>
        <form class="order-form" (ngSubmit)="createTicket()">
          <label>Nomor tiket<input name="ticketNumber" required maxlength="40" [(ngModel)]="ticketDraft.ticketNumber"></label>
          <label>Customer ID<input name="ticketCustomer" [(ngModel)]="ticketDraft.customerId"></label>
          <label>Product ID<input name="ticketProduct" [(ngModel)]="ticketDraft.productId"></label>
          <label>Template instruksi
            <select name="ticketInstructionTemplate" [(ngModel)]="ticketDraft.instructionTemplateId">
              <option value="">Tanpa template</option>
              @for (template of activeInstructionTemplates(); track template.id) {
                <option [value]="template.id">{{ template.code }} · {{ template.name }}</option>
              }
            </select>
          </label>
          <label>Nomor seri<input name="ticketSerial" maxlength="120" [(ngModel)]="ticketDraft.serialNumber"></label>
          <label>Judul<input name="ticketTitle" required maxlength="180" [(ngModel)]="ticketDraft.title"></label>
          <label>Jadwal selesai<input name="ticketDue" type="datetime-local" [(ngModel)]="ticketDraft.scheduledDueAt"></label>
          <label>Estimasi biaya<input name="ticketEstimatedCost" type="number" min="0" step="0.01" [(ngModel)]="ticketDraft.estimatedCost"></label>
          <label class="wide">Deskripsi<textarea name="ticketDescription" rows="2" [(ngModel)]="ticketDraft.description"></textarea></label>
          <label class="wide">Konfigurasi spesifik customer (JSON object)
            <textarea name="ticketConfiguration" rows="3" [(ngModel)]="ticketDraft.configurationJSON"></textarea></label>
          <label class="check"><input name="requiresApproval" type="checkbox" [(ngModel)]="ticketDraft.configurationApprovalRequired">
            Perlu persetujuan konfigurasi customer</label>
          <label class="wide">Langkah komponen (satu per baris: Komponen | pekerjaan | jadwal ISO opsional)
            <textarea name="ticketSteps" rows="2" [disabled]="!!ticketDraft.instructionTemplateId"
              [(ngModel)]="ticketDraft.stepsText"></textarea></label>
          <button type="submit" [disabled]="busy()">Buat tiket</button>
        </form>
        <div class="report-filter">
          <label>Filter laporan tiket
            <select name="ticketReportView" [ngModel]="ticketReportView()" (ngModelChange)="loadTickets($event)">
              <option value="all">Semua tiket</option><option value="open">Masih terbuka</option><option value="overdue">Terlambat</option>
            </select>
          </label>
          @if (ticketSummary(); as summary) {
            <p><strong>{{ summary.overdueCount }}</strong> terlambat · <strong>{{ summary.openCount }}</strong> masih terbuka</p>
          }
        </div>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Kategori produk</th><th>Tiket terbuka</th><th>Estimasi terbuka</th><th>Aktual terbuka</th><th>Tiket terlambat</th><th>Estimasi terlambat</th><th>Aktual terlambat</th></tr></thead>
          <tbody>@for (cost of ticketCostSummary(); track cost.productCategory) {
            <tr><td>{{ cost.productCategory }}</td><td>{{ cost.openTicketCount }}</td>
              <td>{{ formatMoney(cost.openEstimatedCost) }}</td><td>{{ formatMoney(cost.openActualCost) }}</td>
              <td>{{ cost.overdueTicketCount }}</td><td>{{ formatMoney(cost.overdueEstimatedCost) }}</td>
              <td>{{ formatMoney(cost.overdueActualCost) }}</td></tr>
          } @empty { <tr><td colspan="7">Belum ada biaya tiket terbuka untuk diringkas.</td></tr> }</tbody>
        </table></div>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Tiket / customer</th><th>Status</th><th>Jadwal</th><th>Konfigurasi</th><th>Estimasi / aktual</th><th>Aksi</th></tr></thead>
          <tbody>@for (ticket of tickets(); track ticket.id) {
            <tr><td><strong>{{ ticket.ticketNumber }}</strong> · {{ ticket.title }}<br><small>{{ ticket.customerId || 'Internal' }}</small></td>
              <td>{{ ticket.status }}</td><td>{{ ticket.scheduledDueAt ? (ticket.scheduledDueAt | date:'short') : '—' }}<br>{{ ticket.delayReason }}</td>
              <td>{{ ticket.configurationApprovalStatus }}</td><td>{{ formatMoney(ticket.estimatedCost) }} / {{ formatMoney(ticket.actualCost) }}
                <br><button type="button" (click)="editTicketCosts(ticket)">Perbarui biaya</button></td>
              <td class="actions"><button type="button" (click)="showSteps(ticket)">Langkah</button>
                @if (ticket.configurationApprovalStatus === 'pending') {
                  <button type="button" (click)="decideConfiguration(ticket, 'approved')">Catat disetujui customer</button>
                  <button type="button" (click)="decideConfiguration(ticket, 'rejected')">Catat ditolak</button>
                }
                <button type="button" (click)="updateTicket(ticket, 'in_progress')">Mulai</button>
                <button type="button" (click)="updateTicket(ticket, 'ready')">Siap</button></td></tr>
          } @empty { <tr><td colspan="6">Belum ada tiket servis.</td></tr> }</tbody>
        </table></div>
        @if (selectedTicket(); as ticket) {
          <h3>Langkah kerja · {{ ticket.ticketNumber }}</h3>
          <form class="order-form compact" (ngSubmit)="addStep()">
            <label>Komponen<input name="stepComponent" required [(ngModel)]="stepDraft.componentName"></label>
            <label>Pekerjaan<input name="stepWork" required [(ngModel)]="stepDraft.workDescription"></label>
            <label>Jadwal<input name="stepDue" type="datetime-local" [(ngModel)]="stepDraft.scheduledDueAt"></label>
            <button type="submit" [disabled]="busy()">Tambah langkah</button>
          </form>
          <ul class="step-list">@for (step of ticketSteps(); track step.id) {
            <li><strong>{{ step.componentName }}</strong> · {{ step.workDescription }} · {{ step.status }}
              @if (step.scheduledDueAt) { · {{ step.scheduledDueAt | date:'short' }} }
              @if (step.delayReason) { · Tertunda: {{ step.delayReason }} }
              @if (step.status !== 'completed') {
                <button type="button" (click)="updateStep(step, 'in_progress')">Kerjakan</button>
                <button type="button" (click)="updateStep(step, 'completed')">Selesai</button>
                <button type="button" (click)="markStepDelayed(step)">Tandai tertunda</button>
              }
            </li>
          } @empty { <li>Belum ada langkah komponen.</li> }</ul>
        }
      </section>

      <section class="admin-section order-section">
        <h2>Checkout rental</h2>
        <form class="order-form" (ngSubmit)="createRental()">
          <label>Customer ID<input name="rentalCustomer" required [(ngModel)]="rentalDraft.customerId"></label>
          <label>Product ID<input name="rentalProduct" required [(ngModel)]="rentalDraft.productId"></label>
          <label>Lokasi stok ID<input name="rentalLocation" required [(ngModel)]="rentalDraft.locationId"></label>
          <label>Jumlah<input name="rentalQuantity" type="number" min="0.001" step="0.001" required [(ngModel)]="rentalDraft.quantity"></label>
          <label>Deposit<input name="rentalDeposit" type="number" min="0" step="0.01" required [(ngModel)]="rentalDraft.depositAmount"></label>
          <label>Jatuh tempo<input name="rentalDue" type="datetime-local" required [(ngModel)]="rentalDraft.dueAt"></label>
          <label class="wide">Kondisi sebelum rental (JSON object)
            <textarea name="rentalCondition" rows="2" required [(ngModel)]="rentalDraft.conditionJSON"></textarea></label>
          <button type="submit" [disabled]="busy()">Checkout & reservasi stok</button>
        </form>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Customer / barang</th><th>Jumlah</th><th>Deposit</th><th>Jatuh tempo</th><th>Status / kondisi</th><th></th></tr></thead>
          <tbody>@for (rental of rentals(); track rental.id) {
            <tr><td>{{ rental.customerName }} · {{ rental.productName }} ({{ rental.sku }})</td><td>{{ rental.quantity }}</td>
              <td>{{ formatMoney(rental.depositAmount) }}</td><td>{{ rental.dueAt | date:'short' }}</td>
              <td>{{ rental.status }} · sebelum {{ rental.conditionBefore | json }} @if (rental.conditionAfter) { · sesudah {{ rental.conditionAfter | json }} }</td>
              <td>@if (rental.status === 'rented') { <button type="button" (click)="returnRental(rental)">Catat pengembalian</button> }</td></tr>
          } @empty { <tr><td colspan="6">Belum ada transaksi rental.</td></tr> }</tbody>
        </table></div>
      </section>

      <section class="admin-section order-section">
        <h2>Layaway & jadwal pembayaran</h2>
        <form class="order-form" (ngSubmit)="createLayaway()">
          <label>Customer ID<input name="layawayCustomer" required [(ngModel)]="layawayDraft.customerId"></label>
          <label>Lokasi stok ID<input name="layawayLocation" required [(ngModel)]="layawayDraft.locationId"></label>
          <label class="wide">Baris barang JSON (array productId, quantity, unitPrice)
            <textarea name="layawayLines" rows="2" required [(ngModel)]="layawayDraft.linesJSON"></textarea></label>
          <label class="wide">Jadwal JSON (array dueOn YYYY-MM-DD, amount; total wajib sama dengan harga barang)
            <textarea name="layawaySchedule" rows="2" required [(ngModel)]="layawayDraft.scheduleJSON"></textarea></label>
          <button type="submit" [disabled]="busy()">Buat layaway & reservasi stok</button>
        </form>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Customer / item</th><th>Jadwal</th><th>Total / dibayar</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>@for (layaway of layaways(); track layaway.id) {
            <tr><td>{{ layaway.customerName }}<br>@for (line of layaway.lines; track line.productId) { {{ line.productName }} × {{ line.quantity }}<br> }</td>
              <td>@for (item of layaway.schedule; track item.id) { {{ item.dueOn | date:'mediumDate' }} · {{ formatMoney(item.amount) }}
                ({{ formatMoney(item.paidAmount) }}, {{ item.status }})<br> }</td>
              <td>{{ formatMoney(layaway.paidAmount) }} / {{ formatMoney(layaway.totalAmount) }}</td><td>{{ layaway.status }}</td>
              <td class="actions">@if (layaway.status === 'active' || layaway.status === 'ready_for_pickup') {
                <button type="button" (click)="recordPayment(layaway)">Catat pembayaran</button>
                @if (layaway.status === 'ready_for_pickup') { <button type="button" (click)="closeLayaway(layaway, 'collected')">Barang diambil</button> }
                <button type="button" (click)="closeLayaway(layaway, 'cancelled')">Batalkan</button>
              }</td></tr>
          } @empty { <tr><td colspan="5">Belum ada layaway.</td></tr> }</tbody>
        </table></div>
      </section>

      <section class="admin-section order-section">
        <h2>Antrean pesanan khusus</h2>
        <form class="order-form" (ngSubmit)="createSpecialOrder()">
          <label>Customer ID (opsional)<input name="specialCustomer" [(ngModel)]="specialDraft.customerId"></label>
          <label>Product ID<input name="specialProduct" required [(ngModel)]="specialDraft.productId"></label>
          <label>Vendor ID<input name="specialVendor" required [(ngModel)]="specialDraft.vendorId"></label>
          <label>Jumlah<input name="specialQuantity" type="number" min="0.001" step="0.001" required [(ngModel)]="specialDraft.quantity"></label>
          <label>Harga penawaran<input name="specialPrice" type="number" min="0" step="0.01" [(ngModel)]="specialDraft.quotedPrice"></label>
          <label>Perkiraan tiba<input name="specialExpected" type="date" [(ngModel)]="specialDraft.expectedAt"></label>
          <label class="wide">Catatan<input name="specialNotes" maxlength="1000" [(ngModel)]="specialDraft.notes"></label>
          <button type="submit" [disabled]="busy()">Tambah ke antrean</button>
        </form>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Produk / vendor</th><th>Customer</th><th>Jumlah</th><th>Harga / tiba</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>@for (order of specialOrders(); track order.id) {
            <tr><td>{{ order.productName }} ({{ order.sku }})<br>{{ order.vendorName }} · {{ order.vendorId }}</td>
              <td>{{ order.customerName || order.customerId || '—' }}</td><td>{{ order.quantity }}</td>
              <td>{{ order.quotedPrice === null ? '—' : formatMoney(order.quotedPrice) }}<br>{{ order.expectedAt || '—' }}</td>
              <td><select [name]="'orderStatus-' + order.id" [(ngModel)]="order.status">
                <option value="requested">requested</option><option value="quoted">quoted</option><option value="approved">approved</option>
                <option value="ordered">ordered</option><option value="received">received</option><option value="fulfilled">fulfilled</option><option value="cancelled">cancelled</option>
              </select></td><td><button type="button" (click)="saveSpecialOrder(order)">Simpan status</button></td></tr>
          } @empty { <tr><td colspan="6">Antrean pesanan khusus kosong.</td></tr> }</tbody>
        </table></div>
      </section>
    </app-admin-shell>
  `,
  styles: [`
    .order-section { margin-bottom: 20px; }
    .order-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin: 16px 0; align-items: end; }
    .order-form label { display: grid; gap: 5px; font-size: 13px; }
    .order-form .wide { grid-column: 1 / -1; }
    .order-form .check { display: flex; align-items: center; gap: 8px; }
    .order-form input, .order-form textarea, .order-form select, .admin-table select { min-width: 0; padding: 9px; border: 1px solid #dce1ec; border-radius: 7px; font: inherit; }
    .order-form button, .admin-table button, .step-list button { padding: 8px 11px; border: 1px solid #dce1ec; border-radius: 7px; background: #fff; cursor: pointer; margin: 2px; }
    .order-form button[type=submit] { background: #5b4dcc; color: white; }
    .order-form button:disabled { opacity: .6; }
    .report-filter { display: flex; flex-wrap: wrap; align-items: end; gap: 20px; margin: 12px 0; }
    .report-filter label { display: grid; gap: 5px; font-size: 13px; }
    .report-filter select { min-width: 190px; padding: 9px; border: 1px solid #dce1ec; border-radius: 7px; font: inherit; }
    .table-wrap { overflow-x: auto; margin: 12px 0; }
    .admin-table { width: 100%; border-collapse: collapse; }
    .admin-table th, .admin-table td { border-bottom: 1px solid #e8ebf2; padding: 9px; text-align: left; vertical-align: top; }
    .admin-table small { overflow-wrap: anywhere; }
    .actions { min-width: 150px; }
    .compact { max-width: 950px; }
    .step-list { padding-left: 20px; }
    .step-list li { padding: 5px 0; }
    .success-message { padding: 12px; background: #eaf8f0; color: #236a42; border-radius: 8px; }
  `],
})
export class PosServiceOrdersPage implements OnInit {
  private readonly api = inject(PosServiceOrdersApiService);
  private readonly branchSelection = inject(BranchSelectionService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tickets = signal<PosServiceTicket[]>([]);
  protected readonly instructionTemplates = signal<PosServiceInstructionTemplate[]>([]);
  protected readonly editingTemplateId = signal<string | null>(null);
  protected readonly ticketReportView = signal<'all' | 'open' | 'overdue'>('all');
  protected readonly ticketSummary = signal<{ openCount: number; overdueCount: number } | null>(null);
  protected readonly ticketCostSummary = signal<{
    productCategory: string;
    openTicketCount: number;
    overdueTicketCount: number;
    openEstimatedCost: number | string;
    openActualCost: number | string;
    overdueEstimatedCost: number | string;
    overdueActualCost: number | string;
  }[]>([]);
  protected readonly ticketSteps = signal<PosServiceTicketStep[]>([]);
  protected readonly selectedTicket = signal<PosServiceTicket | null>(null);
  protected readonly rentals = signal<PosRental[]>([]);
  protected readonly layaways = signal<PosLayaway[]>([]);
  protected readonly specialOrders = signal<PosSpecialOrder[]>([]);
  protected readonly busy = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly formatMoney = formatMoney;

  protected ticketDraft = {
    ticketNumber: '', customerId: '', productId: '', instructionTemplateId: '', serialNumber: '', title: '', description: '',
    scheduledDueAt: '', estimatedCost: 0, configurationJSON: '{}', configurationApprovalRequired: false, stepsText: ''
  };
  protected templateDraft = { code: '', name: '', description: '', stepsText: '' };
  protected stepDraft = { componentName: '', workDescription: '', scheduledDueAt: '' };
  protected rentalDraft = {
    customerId: '', productId: '', locationId: '', quantity: 1, depositAmount: 0,
    dueAt: '', conditionJSON: '{"condition":"good"}'
  };
  protected layawayDraft = {
    customerId: '', locationId: '', linesJSON: '[{"productId":"","quantity":1,"unitPrice":0}]',
    scheduleJSON: '[{"dueOn":"2026-12-31","amount":0}]'
  };
  protected specialDraft = {
    customerId: '', productId: '', vendorId: '', quantity: 1, quotedPrice: null as number | null,
    expectedAt: '', notes: ''
  };

  ngOnInit(): void {
    this.load();
  }

  protected activeInstructionTemplates(): PosServiceInstructionTemplate[] {
    return this.instructionTemplates().filter((template) => template.active);
  }

  protected saveInstructionTemplate(): void {
    try {
      const steps = this.templateDraft.stepsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
        const [componentName, workDescription, offsetText] = line.split('|').map((part) => part.trim());
        if (!componentName || !workDescription) {
          throw new Error('Setiap langkah template wajib memakai format Komponen | pekerjaan.');
        }
        const dueOffsetHours = offsetText ? Number(offsetText) : null;
        if (dueOffsetHours !== null && (!Number.isInteger(dueOffsetHours) || dueOffsetHours < 0 || dueOffsetHours > 87600)) {
          throw new Error('Offset jadwal template harus berupa jam bulat antara 0 dan 87600.');
        }
        return { componentName, workDescription, dueOffsetHours };
      });
      if (!steps.length) throw new Error('Template harus memiliki sekurangnya satu langkah kerja.');
      const input = {
        code: this.templateDraft.code,
        name: this.templateDraft.name,
        description: this.templateDraft.description || null,
        steps,
      };
      const editingId = this.editingTemplateId();
      const operation = editingId
        ? () => this.api.updateInstructionTemplate(editingId, input)
        : () => this.api.createInstructionTemplate(input);
      this.run(operation, editingId ? 'Template instruksi diperbarui.' : 'Template instruksi dibuat.', () => {
        this.cancelTemplateEdit();
        this.loadInstructionTemplates();
      });
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Format template instruksi tidak valid.');
    }
  }

  protected editInstructionTemplate(template: PosServiceInstructionTemplate): void {
    this.editingTemplateId.set(template.id);
    this.templateDraft = {
      code: template.code,
      name: template.name,
      description: template.description ?? '',
      stepsText: template.steps.map((step) =>
        `${step.componentName} | ${step.workDescription} | ${step.dueOffsetHours ?? ''}`
      ).join('\n'),
    };
  }

  protected cancelTemplateEdit(): void {
    this.editingTemplateId.set(null);
    this.templateDraft = { code: '', name: '', description: '', stepsText: '' };
  }

  protected toggleInstructionTemplate(template: PosServiceInstructionTemplate): void {
    this.run(() => this.api.updateInstructionTemplate(template.id, { active: !template.active }),
      `Template instruksi ${template.active ? 'dinonaktifkan' : 'diaktifkan'}.`,
      () => this.loadInstructionTemplates());
  }

  protected createTicket(): void {
    try {
      const customerConfiguration = this.readJsonObject(this.ticketDraft.configurationJSON, 'Konfigurasi customer');
      const steps = this.ticketDraft.instructionTemplateId ? [] : this.ticketDraft.stepsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
        const [componentName, workDescription, scheduledDueAt] = line.split('|').map((part) => part.trim());
        if (!componentName || !workDescription) throw new Error('Setiap langkah wajib memakai format Komponen | pekerjaan.');
        return { componentName, workDescription, scheduledDueAt: scheduledDueAt ? new Date(scheduledDueAt).toISOString() : null };
      });
      this.run(() => this.api.createTicket({
        branchId: this.branchSelection.selectedBranchId() ?? undefined,
        ticketNumber: this.ticketDraft.ticketNumber,
        instructionTemplateId: this.ticketDraft.instructionTemplateId || null,
        customerId: this.ticketDraft.customerId || null,
        productId: this.ticketDraft.productId || null,
        serialNumber: this.ticketDraft.serialNumber || null,
        title: this.ticketDraft.title,
        description: this.ticketDraft.description || null,
        scheduledDueAt: this.toIso(this.ticketDraft.scheduledDueAt),
        estimatedCost: this.ticketDraft.estimatedCost,
        customerConfiguration,
        configurationApprovalRequired: this.ticketDraft.configurationApprovalRequired,
        steps,
      }), 'Tiket servis dibuat.', () => {
        this.ticketDraft = {
          ticketNumber: '', customerId: '', productId: '', instructionTemplateId: '', serialNumber: '', title: '', description: '',
          scheduledDueAt: '', estimatedCost: 0, configurationJSON: '{}', configurationApprovalRequired: false, stepsText: ''
        };
        this.loadTickets();
      });
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Format tiket tidak valid.');
    }
  }

  protected showSteps(ticket: PosServiceTicket): void {
    this.selectedTicket.set(ticket);
    this.api.listTicketSteps(ticket.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (steps) => this.ticketSteps.set(steps),
      error: (error: unknown) => this.fail(error, 'Langkah kerja gagal dimuat.'),
    });
  }

  protected addStep(): void {
    const ticket = this.selectedTicket();
    if (!ticket) return;
    this.run(() => this.api.addTicketStep(ticket.id, {
      componentName: this.stepDraft.componentName,
      workDescription: this.stepDraft.workDescription,
      scheduledDueAt: this.toIso(this.stepDraft.scheduledDueAt),
    }), 'Langkah kerja ditambahkan.', () => {
      this.stepDraft = { componentName: '', workDescription: '', scheduledDueAt: '' };
      this.showSteps(ticket);
    });
  }

  protected updateStep(step: PosServiceTicketStep, status: ServiceStepStatus): void {
    this.run(() => this.api.updateTicketStep(step.id, { status }), 'Status langkah diperbarui.', () => {
      const ticket = this.selectedTicket();
      if (ticket) this.showSteps(ticket);
    });
  }

  protected markStepDelayed(step: PosServiceTicketStep): void {
    const reason = window.prompt('Alasan keterlambatan (wajib):');
    if (!reason?.trim()) return;
    this.run(() => this.api.updateTicketStep(step.id, { status: 'blocked', delayReason: reason.trim() }),
      'Alasan keterlambatan dicatat.', () => {
        const ticket = this.selectedTicket();
        if (ticket) this.showSteps(ticket);
      });
  }

  protected updateTicket(ticket: PosServiceTicket, status: ServiceTicketStatus): void {
    let scheduledDueAt: string | null | undefined;
    let delayReason: string | null | undefined;
    if (ticket.scheduledDueAt && status !== 'completed' && status !== 'cancelled') {
      const reason = window.prompt('Alasan keterlambatan jadwal (kosongkan jika tidak berubah):');
      if (reason?.trim()) {
        const revised = window.prompt('Jadwal baru (ISO date-time):');
        if (revised?.trim()) {
          scheduledDueAt = new Date(revised).toISOString();
          delayReason = reason.trim();
        }
      }
    }
    const update: { status: ServiceTicketStatus; scheduledDueAt?: string | null; delayReason?: string | null } = { status };
    if (scheduledDueAt !== undefined) Object.assign(update, { scheduledDueAt, delayReason });
    this.run(() => this.api.updateTicket(ticket.id, update), 'Tiket servis diperbarui.', () => this.loadTickets());
  }

  protected editTicketCosts(ticket: PosServiceTicket): void {
    const estimatedInput = window.prompt('Estimasi biaya (nonnegatif):', String(ticket.estimatedCost));
    if (estimatedInput === null) return;
    const estimatedCost = Number(estimatedInput);
    if (!Number.isFinite(estimatedCost) || estimatedCost < 0) return;
    const actualInput = window.prompt('Biaya aktual (nonnegatif):', String(ticket.actualCost));
    if (actualInput === null) return;
    const actualCost = Number(actualInput);
    if (!Number.isFinite(actualCost) || actualCost < 0) return;
    this.run(() => this.api.updateTicket(ticket.id, { estimatedCost, actualCost }),
      'Estimasi dan biaya aktual tiket diperbarui.', () => this.loadTickets());
  }

  protected decideConfiguration(ticket: PosServiceTicket, decision: 'approved' | 'rejected'): void {
    const prompt = decision === 'approved'
      ? 'Catatan konfirmasi persetujuan customer (opsional):'
      : 'Catatan penolakan customer (opsional):';
    const note = window.prompt(prompt);
    if (note === null) return;
    this.run(() => this.api.decideTicketConfiguration(ticket.id, decision, note.trim()),
      'Keputusan konfigurasi customer dicatat.', () => this.loadTickets());
  }

  protected createRental(): void {
    try {
      const conditionBefore = this.readJsonObject(this.rentalDraft.conditionJSON, 'Kondisi sebelum rental');
      this.run(() => this.api.createRental({
        customerId: this.rentalDraft.customerId,
        productId: this.rentalDraft.productId,
        locationId: this.rentalDraft.locationId,
        quantity: this.rentalDraft.quantity,
        depositAmount: this.rentalDraft.depositAmount,
        dueAt: this.toIso(this.rentalDraft.dueAt),
        conditionBefore,
      }), 'Rental di-checkout dan stok direservasi.', () => {
        this.rentalDraft = {
          customerId: '', productId: '', locationId: '', quantity: 1, depositAmount: 0,
          dueAt: '', conditionJSON: '{"condition":"good"}'
        };
        this.loadRentals();
      });
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Data kondisi rental tidak valid.');
    }
  }

  protected returnRental(rental: PosRental): void {
    const condition = window.prompt('Kondisi setelah rental (JSON object):', '{"condition":"good"}');
    if (condition === null) return;
    try {
      const conditionAfter = this.readJsonObject(condition, 'Kondisi setelah rental');
      const returnStatus = window.prompt('Status pengembalian: returned, damaged, atau lost', 'returned');
      if (returnStatus !== 'returned' && returnStatus !== 'damaged' && returnStatus !== 'lost') return;
      const returnNote = window.prompt('Catatan pengembalian (opsional):') ?? '';
      this.run(() => this.api.returnRental(rental.id, { returnStatus, conditionAfter, returnNote }),
        'Pengembalian rental dicatat.', () => this.loadRentals());
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Data kondisi pengembalian tidak valid.');
    }
  }

  protected createLayaway(): void {
    try {
      const lines = this.readJsonArray(this.layawayDraft.linesJSON, 'Baris produk');
      const schedule = this.readJsonArray(this.layawayDraft.scheduleJSON, 'Jadwal pembayaran');
      this.run(() => this.api.createLayaway({
        customerId: this.layawayDraft.customerId,
        locationId: this.layawayDraft.locationId,
        lines,
        schedule,
      }), 'Layaway dibuat dan stok direservasi.', () => this.loadLayaways());
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Data layaway tidak valid.');
    }
  }

  protected recordPayment(layaway: PosLayaway): void {
    const amount = Number(window.prompt('Jumlah pembayaran:', String(Number(layaway.totalAmount) - Number(layaway.paidAmount))));
    if (!Number.isFinite(amount) || amount <= 0) return;
    const paymentMethod = window.prompt('Metode pembayaran:', 'cash');
    if (!paymentMethod?.trim()) return;
    const reference = window.prompt('Referensi pembayaran (opsional):') ?? '';
    this.run(() => this.api.recordLayawayPayment(layaway.id, { amount, paymentMethod: paymentMethod.trim(), reference }),
      'Pembayaran layaway dicatat.', () => this.loadLayaways());
  }

  protected closeLayaway(layaway: PosLayaway, status: 'collected' | 'cancelled'): void {
    if (status === 'cancelled' && !window.confirm('Batalkan layaway dan lepaskan reservasi stok?')) return;
    this.run(() => this.api.updateLayawayStatus(layaway.id, status),
      status === 'collected' ? 'Pengambilan barang dicatat.' : 'Layaway dibatalkan dan reservasi dilepas.',
      () => this.loadLayaways());
  }

  protected createSpecialOrder(): void {
    this.run(() => this.api.createSpecialOrder({
      customerId: this.specialDraft.customerId || null,
      productId: this.specialDraft.productId,
      vendorId: this.specialDraft.vendorId,
      quantity: this.specialDraft.quantity,
      quotedPrice: this.specialDraft.quotedPrice,
      expectedAt: this.specialDraft.expectedAt || null,
      notes: this.specialDraft.notes || null,
    }), 'Pesanan khusus ditambahkan ke antrean.', () => {
      this.specialDraft = { customerId: '', productId: '', vendorId: '', quantity: 1, quotedPrice: null, expectedAt: '', notes: '' };
      this.loadSpecialOrders();
    });
  }

  protected saveSpecialOrder(order: PosSpecialOrder): void {
    this.run(() => this.api.updateSpecialOrder(order.id, { status: order.status as SpecialOrderStatus }),
      'Status pesanan khusus diperbarui.', () => this.loadSpecialOrders());
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  private load(): void {
    this.loadTickets();
    this.loadInstructionTemplates();
    this.loadRentals();
    this.loadLayaways();
    this.loadSpecialOrders();
  }

  protected loadTickets(view: 'all' | 'open' | 'overdue' = this.ticketReportView()): void {
    this.ticketReportView.set(view);
    this.api.getTicketReport(view).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (report) => {
        this.tickets.set(report.tickets);
        this.ticketSummary.set(report.summary);
        this.ticketCostSummary.set(report.costSummaryByCategory);
      },
      error: (error: unknown) => this.fail(error, 'Tiket servis gagal dimuat.'),
    });
  }

  private loadInstructionTemplates(): void {
    this.api.listInstructionTemplates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.instructionTemplates.set(items),
      error: (error: unknown) => this.fail(error, 'Template instruksi gagal dimuat.'),
    });
  }

  private loadRentals(): void {
    this.api.listRentals().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.rentals.set(items),
      error: (error: unknown) => this.fail(error, 'Transaksi rental gagal dimuat.'),
    });
  }

  private loadLayaways(): void {
    this.api.listLayaways().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.layaways.set(items),
      error: (error: unknown) => this.fail(error, 'Layaway gagal dimuat.'),
    });
  }

  private loadSpecialOrders(): void {
    this.api.listSpecialOrders().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.specialOrders.set(items),
      error: (error: unknown) => this.fail(error, 'Antrean pesanan khusus gagal dimuat.'),
    });
  }

  private readJsonObject(text: string, label: string): Record<string, unknown> {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`${label} harus berupa JSON object.`);
    return parsed as Record<string, unknown>;
  }

  private readJsonArray(text: string, label: string): Record<string, unknown>[] {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed) || parsed.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) {
      throw new Error(`${label} harus berupa array JSON object.`);
    }
    return parsed as Record<string, unknown>[];
  }

  private toIso(value: string): string | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error('Format tanggal/jadwal tidak valid.');
    return date.toISOString();
  }

  private run<T>(operation: () => Observable<T>, success: string, after: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.errorMessage.set('');
    operation().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.successMessage.set(success);
        after();
      },
      error: (error: unknown) => this.fail(error, 'Operasi gagal.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.busy.set(false);
    this.errorMessage.set(apiErrorMessage(error, fallback));
  }
}
