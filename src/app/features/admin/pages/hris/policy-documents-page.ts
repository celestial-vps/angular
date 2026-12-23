import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { BranchApiService } from '../../../../core/data-access/branch-api.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import {
  CandidateReference, CompensationHistoryRow, EmployeeTaxDocument, ExpenseApprovalTier, HrisPolicyDocumentsApiService,
  LeaveCarryoverRule, ReferenceResult, TeamLeaveBlock, TravelPolicy,
} from '../../../../core/data-access/hris-policy-documents-api.service';
import { HrisCandidate, HrisEmployee, HrisLeavePolicy } from '../../domain/models/hris.models';
import { StoreBranch } from '../../../../shared/models/branch.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

type Tab = 'expense' | 'travel' | 'tax' | 'compensation' | 'leave' | 'recruitment';
const today = (): string => new Date().toISOString().slice(0, 10);
const addDays = (days: number): string => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const orNull = (value: string): string | null => value.trim() || null;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, UiAdminShell, CurrencyPipe, DatePipe, NgTemplateOutlet],
  selector: 'app-hris-policy-documents-page',
  templateUrl: './policy-documents-page.html',
  styleUrl: './policy-documents-page.scss',
})
export class HrisPolicyDocumentsPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly api = inject(HrisPolicyDocumentsApiService);
  private readonly hris = inject(HrisApiService);
  private readonly branchesApi = inject(BranchApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tabs: ReadonlyArray<{ key: Tab; label: string }> = [
    { key: 'expense', label: 'Persetujuan Biaya' },
    { key: 'travel', label: 'Perjalanan Dinas' },
    { key: 'tax', label: 'Dokumen Pajak' },
    { key: 'compensation', label: 'Riwayat Kompensasi' },
    { key: 'leave', label: 'Cuti Tim & Carry-over' },
    { key: 'recruitment', label: 'Rekrutmen' },
  ];
  protected readonly referenceResults: ReadonlyArray<{ value: ReferenceResult; label: string }> = [
    { value: 'pending', label: 'Belum dicek' }, { value: 'satisfactory', label: 'Memuaskan' },
    { value: 'concern', label: 'Ada catatan' }, { value: 'unavailable', label: 'Tidak dapat dihubungi' },
  ];
  protected readonly tab = signal<Tab>('expense');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  // Shared pickers
  protected readonly employeeSearch = signal('');
  protected readonly employees = signal<HrisEmployee[]>([]);
  protected readonly selectedEmployeeId = signal('');
  protected readonly branches = signal<StoreBranch[]>([]);
  protected readonly leavePolicies = signal<HrisLeavePolicy[]>([]);

  // Expense tiers
  protected readonly tiers = signal<ExpenseApprovalTier[]>([]);
  protected readonly tierDraft = signal({ minAmount: 0, maxAmount: '', approverRole: '', step: 1 });
  // Travel
  protected readonly policies = signal<TravelPolicy[]>([]);
  protected readonly policyDraft = signal({ roleCode: '', destinationRegion: '', dailyLimit: 0, requiresReceipts: true, effectiveFrom: today(), effectiveTo: '' });
  // Tax documents
  protected readonly taxDocuments = signal<EmployeeTaxDocument[]>([]);
  protected readonly taxFilterEmployee = signal(false);
  protected readonly taxDraft = signal({ documentType: '', documentNumber: '', documentDate: '', expiresAt: '', storageKey: '' });
  // Compensation
  protected readonly compensation = signal<CompensationHistoryRow[]>([]);
  // Leave
  protected readonly leaveRange = signal({ from: today(), to: addDays(180) });
  protected readonly leaveBlocks = signal<TeamLeaveBlock[]>([]);
  protected readonly blockDraft = signal({ branchId: '', department: '', startsOn: today(), endsOn: today(), name: '' });
  protected readonly carryoverRules = signal<LeaveCarryoverRule[]>([]);
  protected readonly carryoverDraft = signal({ leavePolicyId: '', maxDays: 0, expiryMonths: 3 });
  // Recruitment
  protected readonly templateDraft = signal({ code: '', name: '', body: '', fields: '' });
  protected readonly candidateSearch = signal('');
  protected readonly candidates = signal<HrisCandidate[]>([]);
  protected readonly selectedCandidateId = signal('');
  protected readonly references = signal<CandidateReference[]>([]);
  protected readonly referenceDraft = signal<{ referenceName: string; relationship: string; contactNote: string; notes: string; result: ReferenceResult }>({
    referenceName: '', relationship: '', contactNote: '', notes: '', result: 'pending',
  });

  ngOnInit(): void {
    this.loadTiers();
    this.searchEmployees();
    this.branchesApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.branches.set(rows.filter((branch) => branch.active)),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Daftar cabang tidak dapat dimuat.')),
    });
  }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab); this.errorMessage.set(''); this.successMessage.set('');
    if (tab === 'expense') this.loadTiers();
    if (tab === 'travel') this.loadPolicies();
    if (tab === 'tax') this.loadTaxDocuments();
    if (tab === 'compensation' && this.selectedEmployeeId()) this.loadCompensation();
    if (tab === 'leave') { this.loadLeaveBlocks(); this.loadCarryover(); this.loadLeavePolicies(); }
    if (tab === 'recruitment' && !this.candidates().length) this.searchCandidates();
  }

  // Employee picker
  protected searchEmployees(): void {
    this.run(this.hris.getEmployees({ search: this.employeeSearch().trim(), limit: 20, status: 'active' }), (page) => {
      this.employees.set(page.data);
      if (!page.data.some((employee) => employee.id === this.selectedEmployeeId())) this.selectedEmployeeId.set('');
    }, 'Daftar karyawan tidak dapat dimuat.');
  }
  protected selectEmployee(id: string): void {
    this.selectedEmployeeId.set(id);
    if (this.tab() === 'compensation') { if (id) this.loadCompensation(); else this.compensation.set([]); }
    if (this.tab() === 'tax' && this.taxFilterEmployee()) this.loadTaxDocuments();
  }

  // Expense tiers
  protected loadTiers(): void { this.run(this.api.listExpenseApprovalTiers(), (rows) => this.tiers.set(rows), 'Tingkat persetujuan biaya tidak dapat dimuat.'); }
  protected updateTier<K extends keyof ReturnType<typeof this.tierDraft>>(key: K, value: ReturnType<typeof this.tierDraft>[K]): void { this.tierDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected saveTier(): void {
    const draft = this.tierDraft();
    const max = draft.maxAmount === '' ? null : Number(draft.maxAmount);
    if (!draft.approverRole.trim()) { this.errorMessage.set('Peran penyetuju wajib diisi.'); return; }
    if (draft.minAmount < 0 || (max !== null && (Number.isNaN(max) || max < draft.minAmount))) { this.errorMessage.set('Batas atas harus kosong atau lebih besar dari batas bawah.'); return; }
    this.save(this.api.saveExpenseApprovalTier({ minAmount: draft.minAmount, maxAmount: max, approverRole: draft.approverRole.trim(), step: draft.step }), () => {
      this.tierDraft.set({ minAmount: 0, maxAmount: '', approverRole: '', step: 1 }); this.successMessage.set('Tingkat persetujuan tersimpan.'); this.loadTiers();
    }, 'Tingkat persetujuan tidak dapat disimpan.');
  }

  // Travel policies
  protected loadPolicies(): void { this.run(this.api.listTravelPolicies(), (rows) => this.policies.set(rows), 'Kebijakan perjalanan dinas tidak dapat dimuat.'); }
  protected updatePolicy<K extends keyof ReturnType<typeof this.policyDraft>>(key: K, value: ReturnType<typeof this.policyDraft>[K]): void { this.policyDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected savePolicy(): void {
    const draft = this.policyDraft();
    if (!draft.effectiveFrom || draft.dailyLimit < 0) { this.errorMessage.set('Batas harian dan tanggal berlaku wajib diisi.'); return; }
    if (draft.effectiveTo && draft.effectiveTo < draft.effectiveFrom) { this.errorMessage.set('Tanggal akhir tidak boleh sebelum tanggal mulai.'); return; }
    this.save(this.api.saveTravelPolicy({
      roleCode: orNull(draft.roleCode), destinationRegion: orNull(draft.destinationRegion), dailyLimit: draft.dailyLimit,
      requiresReceipts: draft.requiresReceipts, effectiveFrom: draft.effectiveFrom, effectiveTo: orNull(draft.effectiveTo),
    }), () => {
      this.policyDraft.set({ roleCode: '', destinationRegion: '', dailyLimit: 0, requiresReceipts: true, effectiveFrom: today(), effectiveTo: '' });
      this.successMessage.set('Kebijakan perjalanan dinas tersimpan.'); this.loadPolicies();
    }, 'Kebijakan tidak dapat disimpan.');
  }

  // Tax documents
  protected loadTaxDocuments(): void {
    const employeeId = this.taxFilterEmployee() ? this.selectedEmployeeId() : '';
    this.run(this.api.listTaxDocuments(employeeId || undefined), (rows) => this.taxDocuments.set(rows), 'Dokumen pajak tidak dapat dimuat.');
  }
  protected setTaxFilter(value: boolean): void { this.taxFilterEmployee.set(value); this.loadTaxDocuments(); }
  protected updateTax<K extends keyof ReturnType<typeof this.taxDraft>>(key: K, value: ReturnType<typeof this.taxDraft>[K]): void { this.taxDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected saveTaxDocument(): void {
    const draft = this.taxDraft();
    if (!this.selectedEmployeeId()) { this.errorMessage.set('Pilih karyawan terlebih dahulu.'); return; }
    if (!draft.documentType.trim()) { this.errorMessage.set('Jenis dokumen wajib diisi.'); return; }
    this.save(this.api.createTaxDocument({
      employeeId: this.selectedEmployeeId(), documentType: draft.documentType.trim(), documentNumber: orNull(draft.documentNumber),
      documentDate: orNull(draft.documentDate), expiresAt: orNull(draft.expiresAt), storageKey: orNull(draft.storageKey),
    }), () => {
      this.taxDraft.set({ documentType: '', documentNumber: '', documentDate: '', expiresAt: '', storageKey: '' });
      this.successMessage.set('Dokumen pajak tersimpan.'); this.loadTaxDocuments();
    }, 'Dokumen pajak tidak dapat disimpan.');
  }
  protected expiringSoon(document: EmployeeTaxDocument): boolean {
    return !!document.expires_at && document.expires_at.slice(0, 10) <= addDays(60);
  }

  // Compensation history
  protected loadCompensation(): void {
    const id = this.selectedEmployeeId();
    if (!id) return;
    this.run(this.api.getCompensationHistory(id), (rows) => this.compensation.set(rows), 'Riwayat kompensasi tidak dapat dimuat.');
  }
  protected delta(row: CompensationHistoryRow): number {
    return Number(row.new_salary) + Number(row.new_allowance) - Number(row.old_salary) - Number(row.old_allowance);
  }

  // Leave blocks + carry-over
  protected loadLeavePolicies(): void { this.run(this.hris.getLeavePolicies(), (rows) => this.leavePolicies.set(rows), 'Kebijakan cuti tidak dapat dimuat.'); }
  protected updateLeaveRange(key: 'from' | 'to', value: string): void { this.leaveRange.update((range) => ({ ...range, [key]: value })); }
  protected loadLeaveBlocks(): void {
    const { from, to } = this.leaveRange();
    if (!from || !to || to < from) { this.errorMessage.set('Rentang tanggal tidak valid.'); return; }
    this.run(this.api.listTeamLeaveBlocks(from, to), (rows) => this.leaveBlocks.set(rows), 'Blokir cuti tidak dapat dimuat.');
  }
  protected updateBlock<K extends keyof ReturnType<typeof this.blockDraft>>(key: K, value: ReturnType<typeof this.blockDraft>[K]): void { this.blockDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected saveBlock(): void {
    const draft = this.blockDraft();
    if (draft.name.trim().length < 2) { this.errorMessage.set('Nama blokir wajib diisi.'); return; }
    if (!draft.startsOn || !draft.endsOn || draft.endsOn < draft.startsOn) { this.errorMessage.set('Tanggal selesai tidak boleh sebelum tanggal mulai.'); return; }
    this.save(this.api.createTeamLeaveBlock({
      branchId: orNull(draft.branchId), department: orNull(draft.department), startsOn: draft.startsOn, endsOn: draft.endsOn, name: draft.name.trim(),
    }), () => {
      this.blockDraft.update((current) => ({ ...current, name: '', department: '' })); this.successMessage.set('Blokir cuti tim tersimpan.'); this.loadLeaveBlocks();
    }, 'Blokir cuti tidak dapat disimpan.');
  }
  protected branchLabel(id: string | null): string {
    if (!id) return 'Semua cabang';
    const branch = this.branches().find((item) => item.id === id);
    return branch ? `${branch.code} - ${branch.name}` : id;
  }
  protected loadCarryover(): void { this.run(this.api.listLeaveCarryoverRules(), (rows) => this.carryoverRules.set(rows), 'Aturan carry-over tidak dapat dimuat.'); }
  protected updateCarryover<K extends keyof ReturnType<typeof this.carryoverDraft>>(key: K, value: ReturnType<typeof this.carryoverDraft>[K]): void { this.carryoverDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected editCarryover(rule: LeaveCarryoverRule): void {
    this.carryoverDraft.set({ leavePolicyId: rule.leave_policy_id, maxDays: Number(rule.max_days), expiryMonths: rule.expiry_months });
  }
  protected saveCarryover(): void {
    const draft = this.carryoverDraft();
    if (!draft.leavePolicyId) { this.errorMessage.set('Pilih kebijakan cuti.'); return; }
    if (draft.maxDays < 0 || draft.expiryMonths < 1 || draft.expiryMonths > 24) { this.errorMessage.set('Maksimal hari tidak boleh negatif dan masa berlaku 1-24 bulan.'); return; }
    this.save(this.api.saveLeaveCarryoverRule(draft), () => { this.successMessage.set('Aturan carry-over tersimpan.'); this.loadCarryover(); }, 'Aturan carry-over tidak dapat disimpan.');
  }

  // Recruitment
  protected updateTemplate<K extends keyof ReturnType<typeof this.templateDraft>>(key: K, value: ReturnType<typeof this.templateDraft>[K]): void { this.templateDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected saveTemplate(): void {
    const draft = this.templateDraft();
    if (!/^[A-Za-z0-9_.-]{2,60}$/.test(draft.code.trim())) { this.errorMessage.set('Kode template 2-60 karakter: huruf, angka, titik, garis bawah, atau strip.'); return; }
    if (!draft.name.trim() || !draft.body.trim()) { this.errorMessage.set('Nama dan isi template wajib diisi.'); return; }
    const fields = draft.fields.split(',').map((field) => field.trim()).filter(Boolean);
    this.save(this.api.saveOfferTemplate({ code: draft.code.trim(), name: draft.name.trim(), body: draft.body.trim(), fields }), () => {
      this.templateDraft.set({ code: '', name: '', body: '', fields: '' }); this.successMessage.set('Template surat penawaran tersimpan. Kode yang sama akan memperbarui template lama.');
    }, 'Template tidak dapat disimpan.');
  }
  protected searchCandidates(): void {
    this.run(this.hris.getCandidates({ search: this.candidateSearch().trim(), limit: 20 }), (page) => {
      this.candidates.set(page.data);
      if (!page.data.some((candidate) => candidate.id === this.selectedCandidateId())) { this.selectedCandidateId.set(''); this.references.set([]); }
    }, 'Daftar kandidat tidak dapat dimuat.');
  }
  protected selectCandidate(id: string): void {
    this.selectedCandidateId.set(id);
    if (id) this.loadReferences(); else this.references.set([]);
  }
  protected loadReferences(): void {
    const id = this.selectedCandidateId();
    if (!id) return;
    this.run(this.api.listCandidateReferences(id), (rows) => this.references.set(rows), 'Referensi kandidat tidak dapat dimuat.');
  }
  protected updateReference<K extends keyof ReturnType<typeof this.referenceDraft>>(key: K, value: ReturnType<typeof this.referenceDraft>[K]): void { this.referenceDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected saveReference(): void {
    const draft = this.referenceDraft();
    if (!this.selectedCandidateId()) { this.errorMessage.set('Pilih kandidat terlebih dahulu.'); return; }
    if (!draft.referenceName.trim() || !draft.relationship.trim()) { this.errorMessage.set('Nama pemberi referensi dan hubungannya wajib diisi.'); return; }
    this.save(this.api.createCandidateReference({
      candidateId: this.selectedCandidateId(), referenceName: draft.referenceName.trim(), relationship: draft.relationship.trim(),
      contactNote: orNull(draft.contactNote), notes: orNull(draft.notes), result: draft.result,
    }), () => {
      this.referenceDraft.set({ referenceName: '', relationship: '', contactNote: '', notes: '', result: 'pending' });
      this.successMessage.set('Referensi kandidat tersimpan.'); this.loadReferences();
    }, 'Referensi tidak dapat disimpan.');
  }
  protected resultLabel(result: ReferenceResult): string { return this.referenceResults.find((item) => item.value === result)?.label ?? result; }

  protected num(value: number | string): number { return Number(value); }
  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }

  private run<T>(source: Observable<T>, onNext: (value: T) => void, fallback: string): void {
    this.loading.set(true);
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => { this.loading.set(false); onNext(value); },
      error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, fallback)); },
    });
  }
  private save<T>(source: Observable<T>, onNext: (value: T) => void, fallback: string): void {
    this.saving.set(true); this.errorMessage.set(''); this.successMessage.set('');
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => { this.saving.set(false); onNext(value); },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, fallback)); },
    });
  }
}
