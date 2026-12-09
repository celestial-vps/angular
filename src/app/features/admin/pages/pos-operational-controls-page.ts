import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { PosOperationalControlsApiService } from '../../../core/data-access/pos-operational-controls-api.service';
import {
  PickupSlot,
  PosBankStatement,
  PosBankStatementRow,
  PosCashFund,
  PosCashFundTransaction,
  PosCashHandoff,
} from '../../../shared/models/pos-operational-controls.models';
import { UiAdminShell } from '../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../shared/utils/api-error-message';
import { formatMoney } from '../../../shared/utils/format-money';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
  selector: 'app-pos-operational-controls-page',
  template: `
    <app-admin-shell title="Kontrol operasional POS"
      description="Kas kecil, serah-terima uang, rekonsiliasi mutasi bank, dan slot pickup."
      [errorMessage]="errorMessage()" (logout)="logout()" (dismissError)="errorMessage.set('')">
      @if (successMessage()) { <p class="success-message" role="status">{{ successMessage() }}</p> }

      <section class="admin-section control-section">
        <h2>Kas kecil metode imprest</h2>
        <form class="control-form" (ngSubmit)="createFund()">
          <label>Kode<input name="fundCode" required maxlength="40" [(ngModel)]="fundDraft.code"></label>
          <label>Nama<input name="fundName" required maxlength="120" [(ngModel)]="fundDraft.name"></label>
          <label>Branch ID (opsional)<input name="fundBranch" [(ngModel)]="fundDraft.branchId"></label>
          <label>Saldo imprest<input name="fundFloat" required type="number" min="0.01" step="0.01" [(ngModel)]="fundDraft.fixedFloat"></label>
          <button type="submit" [disabled]="busy()">Buat dana</button>
        </form>
        <div class="control-table-wrap"><table class="admin-table">
          <thead><tr><th>Cabang</th><th>Dana</th><th>Saldo</th><th>Imprest</th><th>Aksi</th></tr></thead>
          <tbody>@for (fund of funds(); track fund.id) {
            <tr><td>{{ fund.branchId || 'Umum' }}</td><td>{{ fund.name }} ({{ fund.code }})</td>
              <td>{{ formatMoney(fund.balance) }}</td><td>{{ formatMoney(fund.fixedFloat) }}</td>
              <td><button type="button" (click)="selectFund(fund)">Catat transaksi</button></td></tr>
          } @empty { <tr><td colspan="5">Belum ada dana kas kecil.</td></tr> }</tbody>
        </table></div>
        @if (selectedFund(); as fund) {
          <h3>Transaksi: {{ fund.name }}</h3>
          <form class="control-form" (ngSubmit)="postFundTransaction()">
            <label>Jenis<select name="fundTransactionType" [(ngModel)]="fundTransactionDraft.transactionType">
              <option value="expense">Pengeluaran</option><option value="replenish">Pengisian kembali</option>
            </select></label>
            <label>Nominal<input name="fundTransactionAmount" type="number" min="0.01" step="0.01" required [(ngModel)]="fundTransactionDraft.amount"></label>
            <label>Referensi<input name="fundTransactionReference" required maxlength="120" [(ngModel)]="fundTransactionDraft.reference"></label>
            <label>Deskripsi<input name="fundTransactionDescription" required maxlength="500" [(ngModel)]="fundTransactionDraft.description"></label>
            <label>Referensi bukti<input name="fundTransactionReceipt" maxlength="240" [(ngModel)]="fundTransactionDraft.receiptReference"></label>
            <button type="submit" [disabled]="busy()">Simpan transaksi</button>
          </form>
          <ul class="control-history">@for (entry of fundTransactions(); track entry.id) {
            <li>{{ entry.createdAt | date:'medium' }} · {{ entry.transactionType }} · {{ formatMoney(entry.amount) }}
              · saldo {{ formatMoney(entry.balanceAfter) }} · {{ entry.description }} ({{ entry.reference }})</li>
          }</ul>
        }
      </section>

      <section class="admin-section control-section">
        <h2>Serah-terima kas / setoran brankas</h2>
        <form class="control-form" (ngSubmit)="createHandoff()">
          <label>Penerima user ID (atau setoran brankas)<input name="handoffRecipient" [(ngModel)]="handoffDraft.toUserId"></label>
          <label>Referensi brankas<input name="handoffSafe" [(ngModel)]="handoffDraft.safeReference"></label>
          <label>Nominal<input name="handoffAmount" required type="number" min="0.01" step="0.01" [(ngModel)]="handoffDraft.amount"></label>
          <label>Catatan<input name="handoffNote" maxlength="500" [(ngModel)]="handoffDraft.note"></label>
          <button type="submit" [disabled]="busy()">Catat serah-terima</button>
        </form>
        <div class="control-table-wrap"><table class="admin-table">
          <thead><tr><th>Dibuat</th><th>Tujuan</th><th>Jumlah</th><th>Status</th><th>Catatan</th><th></th></tr></thead>
          <tbody>@for (handoff of handoffs(); track handoff.id) {
            <tr><td>{{ handoff.createdAt | date:'short' }}</td><td>{{ handoff.toUserId || handoff.safeReference }}</td>
              <td>{{ formatMoney(handoff.amount) }}</td><td>{{ handoff.status }}</td><td>{{ handoff.note }}</td>
              <td>@if (handoff.status === 'pending') {
                <button type="button" (click)="decideHandoff(handoff, 'accepted')">Konfirmasi</button>
                <button type="button" (click)="decideHandoff(handoff, 'rejected')">Tolak</button>
              }</td></tr>
          } @empty { <tr><td colspan="6">Belum ada serah-terima.</td></tr> }</tbody>
        </table></div>
      </section>

      <section class="admin-section control-section">
        <h2>Rekonsiliasi mutasi bank CSV</h2>
        <p>Header wajib: <code>transaction_date,reference,direction,amount</code>; kolom <code>description</code> opsional.
          Nilai direction: <code>credit</code> atau <code>debit</code>. Hasil impor hanya mencocokkan dan tidak mengubah transaksi/jurnal.</p>
        <form class="control-form" (ngSubmit)="importStatement()">
          <label>Nama rekening<input name="bankAccountLabel" required [(ngModel)]="bankDraft.accountLabel"></label>
          <label>Referensi mutasi<input name="bankStatementReference" required [(ngModel)]="bankDraft.statementReference"></label>
          <label class="csv-field">Isi CSV<textarea name="bankCsv" required rows="6" [(ngModel)]="bankDraft.csv"></textarea></label>
          <button type="submit" [disabled]="busy()">Impor dan cocokkan</button>
        </form>
        <div class="control-table-wrap"><table class="admin-table">
          <thead><tr><th>Rekening</th><th>Referensi</th><th>Baris</th><th>Cocok</th><th>Perlu ditinjau</th><th>Diimpor</th><th></th></tr></thead>
          <tbody>@for (statement of statements(); track statement.id) {
            <tr><td>{{ statement.accountLabel }}</td><td>{{ statement.statementReference }}</td>
              <td>{{ statement.rowCount }}</td><td>{{ statement.matchedCount }}</td><td>{{ statement.unmatchedCount }}</td>
              <td>{{ statement.importedAt | date:'short' }}</td><td><button type="button" (click)="viewStatement(statement)">Detail</button></td></tr>
          } @empty { <tr><td colspan="7">Belum ada mutasi bank diimpor.</td></tr> }</tbody>
        </table></div>
        @if (statementRows().length) {
          <div class="control-table-wrap"><table class="admin-table">
            <thead><tr><th>Tanggal</th><th>Referensi</th><th>Arah</th><th>Nominal</th><th>Hasil</th><th>Nominal sistem</th></tr></thead>
            <tbody>@for (row of statementRows(); track row.rowNumber) {
              <tr><td>{{ row.transactionDate }}</td><td>{{ row.reference }}</td><td>{{ row.direction }}</td>
                <td>{{ formatMoney(row.amount) }}</td><td>{{ row.matchType }}</td>
                <td>{{ row.expectedAmount === null ? '—' : formatMoney(row.expectedAmount) }}</td></tr>
            }</tbody>
          </table></div>
        }
      </section>

      <section class="admin-section control-section">
        <h2>Kapasitas slot pickup</h2>
        <form class="control-form" (ngSubmit)="createPickupSlot()">
          <label>Warehouse ID<input name="pickupWarehouseId" required [(ngModel)]="slotDraft.warehouseId"></label>
          <label>Mulai<input name="pickupStart" required type="datetime-local" [(ngModel)]="slotDraft.startsAt"></label>
          <label>Selesai<input name="pickupEnd" required type="datetime-local" [(ngModel)]="slotDraft.endsAt"></label>
          <label>Kapasitas<input name="pickupCapacity" required type="number" min="1" step="1" [(ngModel)]="slotDraft.capacity"></label>
          <button type="submit" [disabled]="busy()">Buat slot</button>
          <button type="button" (click)="loadSlots()">Muat slot</button>
        </form>
        <div class="control-table-wrap"><table class="admin-table">
          <thead><tr><th>Warehouse</th><th>Mulai</th><th>Selesai</th><th>Terisi</th><th>Sisa kapasitas</th></tr></thead>
          <tbody>@for (slot of slots(); track slot.id) {
            <tr><td>{{ slot.warehouseId }}</td><td>{{ slot.startsAt | date:'short' }}</td><td>{{ slot.endsAt | date:'short' }}</td>
              <td>{{ slot.bookedCount }}</td><td>{{ slot.availableCapacity }}</td></tr>
          } @empty { <tr><td colspan="5">Pilih warehouse untuk memuat slot.</td></tr> }</tbody>
        </table></div>
      </section>
    </app-admin-shell>
  `,
  styles: [`
    .control-section { margin-bottom: 20px; }
    .control-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin: 16px 0; }
    .control-form label { display: grid; gap: 5px; font-size: 13px; }
    .control-form input, .control-form select, .control-form textarea { min-width: 0; padding: 9px; border: 1px solid #dce1ec; border-radius: 7px; font: inherit; }
    .control-form button, .control-table-wrap button { padding: 8px 12px; border: 1px solid #dce1ec; border-radius: 7px; background: #fff; cursor: pointer; }
    .control-form button[type=submit] { background: #5b4dcc; color: white; }
    .control-form button:disabled { opacity: .6; }
    .csv-field { grid-column: 1 / -1; }
    .control-table-wrap { overflow-x: auto; margin: 12px 0; }
    .control-history { max-height: 220px; overflow: auto; }
    .control-history li { padding: 5px 0; }
    .success-message { padding: 12px; background: #eaf8f0; color: #236a42; border-radius: 8px; }
  `],
})
export class PosOperationalControlsPage implements OnInit {
  private readonly api = inject(PosOperationalControlsApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly funds = signal<PosCashFund[]>([]);
  protected readonly fundTransactions = signal<PosCashFundTransaction[]>([]);
  protected readonly selectedFund = signal<PosCashFund | null>(null);
  protected readonly handoffs = signal<PosCashHandoff[]>([]);
  protected readonly statements = signal<PosBankStatement[]>([]);
  protected readonly statementRows = signal<PosBankStatementRow[]>([]);
  protected readonly slots = signal<PickupSlot[]>([]);
  protected readonly busy = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly formatMoney = formatMoney;
  protected fundDraft = { code: '', name: '', branchId: '', fixedFloat: 0, custodianId: '' };
  protected fundTransactionDraft = { transactionType: 'expense' as 'expense' | 'replenish', amount: 0, reference: '', description: '', receiptReference: '' };
  protected handoffDraft = { toUserId: '', safeReference: '', amount: 0, note: '' };
  protected bankDraft = { accountLabel: '', statementReference: '', csv: '' };
  protected slotDraft = { warehouseId: '', startsAt: '', endsAt: '', capacity: 1 };

  ngOnInit(): void {
    this.load();
  }

  protected createFund(): void {
    this.run(() => this.api.createCashFund({
      ...this.fundDraft,
      branchId: this.fundDraft.branchId || null,
      custodianId: this.fundDraft.custodianId || null,
    }), 'Dana kas kecil berhasil dibuat.', () => {
      this.fundDraft = { code: '', name: '', branchId: '', fixedFloat: 0, custodianId: '' };
      this.api.listCashFunds().subscribe((data) => this.funds.set(data));
    });
  }

  protected selectFund(fund: PosCashFund): void {
    this.selectedFund.set(fund);
    this.api.listCashFundTransactions(fund.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.fundTransactions.set(data),
      error: (error: unknown) => this.fail(error, 'Transaksi kas kecil gagal dimuat.'),
    });
  }

  protected postFundTransaction(): void {
    const fund = this.selectedFund();
    if (!fund) return;
    this.run(() => this.api.createCashFundTransaction(fund.id, {
      ...this.fundTransactionDraft,
      receiptReference: this.fundTransactionDraft.receiptReference || null,
    }), 'Transaksi kas kecil berhasil dicatat.', () => {
      this.fundTransactionDraft = { transactionType: 'expense', amount: 0, reference: '', description: '', receiptReference: '' };
      this.load();
      const current = this.funds().find((entry) => entry.id === fund.id);
      if (current) this.selectFund(current);
    });
  }

  protected createHandoff(): void {
    if (Boolean(this.handoffDraft.toUserId) === Boolean(this.handoffDraft.safeReference)) {
      this.errorMessage.set('Isi salah satu: penerima user atau referensi setoran brankas.');
      return;
    }
    this.run(() => this.api.createCashHandoff({
      ...(this.handoffDraft.toUserId ? { toUserId: this.handoffDraft.toUserId } : { safeReference: this.handoffDraft.safeReference }),
      amount: this.handoffDraft.amount,
      note: this.handoffDraft.note,
    }), 'Serah-terima kas berhasil dicatat.', () => {
      this.handoffDraft = { toUserId: '', safeReference: '', amount: 0, note: '' };
      this.load();
    });
  }

  protected decideHandoff(handoff: PosCashHandoff, status: 'accepted' | 'rejected'): void {
    const note = window.prompt(`Catatan ${status === 'accepted' ? 'konfirmasi' : 'penolakan'} (wajib):`);
    if (!note?.trim()) return;
    this.run(() => this.api.decideCashHandoff(handoff.id, status, note.trim()),
      `Serah-terima ${status === 'accepted' ? 'dikonfirmasi' : 'ditolak'}.`, () => this.load());
  }

  protected importStatement(): void {
    this.run(() => this.api.importBankStatement(this.bankDraft),
      'Mutasi diimpor dan hasil pencocokan tersedia.', () => {
        this.bankDraft = { accountLabel: '', statementReference: '', csv: '' };
        this.load();
      });
  }

  protected viewStatement(statement: PosBankStatement): void {
    this.api.listBankStatementRows(statement.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.statementRows.set(rows),
      error: (error: unknown) => this.fail(error, 'Detail rekonsiliasi gagal dimuat.'),
    });
  }

  protected createPickupSlot(): void {
    this.run(() => this.api.createPickupSlot({
      warehouseId: this.slotDraft.warehouseId,
      startsAt: new Date(this.slotDraft.startsAt).toISOString(),
      endsAt: new Date(this.slotDraft.endsAt).toISOString(),
      capacity: this.slotDraft.capacity,
    }), 'Slot pickup berhasil dibuat.', () => this.loadSlots());
  }

  protected loadSlots(): void {
    const warehouseId = this.slotDraft.warehouseId.trim();
    if (!warehouseId) return;
    this.api.listPickupSlots(warehouseId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (slots) => this.slots.set(slots),
      error: (error: unknown) => this.fail(error, 'Slot pickup gagal dimuat.'),
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  private load(): void {
    this.api.listCashFunds().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.funds.set(data),
      error: (error: unknown) => this.fail(error, 'Dana kas kecil gagal dimuat.'),
    });
    this.api.listCashHandoffs().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.handoffs.set(data),
      error: (error: unknown) => this.fail(error, 'Serah-terima kas gagal dimuat.'),
    });
    this.api.listBankStatements().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.statements.set(data),
      error: (error: unknown) => this.fail(error, 'Riwayat rekonsiliasi gagal dimuat.'),
    });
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
