import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisEmployeeExperienceApiService, EmployeeDirectoryRecord, HrisContract, HrisProfileRequest, HrisServiceRequest, HrisCustomField, HrisRetentionPolicy, HrisRecognition } from '../../../../core/data-access/hris-employee-experience-api.service';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';

@Component({
  selector: 'app-employee-experience-page', standalone: true, imports: [CommonModule, FormsModule, UiAdminShell],
  templateUrl: './employee-experience-page.html', styleUrl: './employee-experience-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeExperiencePage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = inject(HrisEmployeeExperienceApiService);
  readonly isAdmin = signal(typeof window !== 'undefined' && window.location.pathname.startsWith('/admin/'));
  readonly busy = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly activeTab = signal<'directory' | 'contracts' | 'approvals' | 'helpdesk' | 'self' | 'configuration'>('directory');
  search = '';
  readonly employees = signal<EmployeeDirectoryRecord[]>([]);
  readonly colleagues = signal<Array<{ id: string; fullName: string }>>([]);
  readonly contracts = signal<HrisContract[]>([]);
  readonly expiring = signal<HrisContract[]>([]);
  readonly profileRequests = signal<HrisProfileRequest[]>([]);
  readonly serviceRequests = signal<HrisServiceRequest[]>([]);
  readonly contacts = signal<Array<Record<string, unknown>>>([]);
  readonly customFields = signal<HrisCustomField[]>([]);
  readonly retentionPolicies = signal<HrisRetentionPolicy[]>([]);
  readonly recognitions = signal<HrisRecognition[]>([]);
  readonly policyAcknowledgements = signal<Array<{ policyKey: string; version: string; acknowledgedAt: string }>>([]);
  readonly selectedEmployee = signal<EmployeeDirectoryRecord | null>(null);
  readonly employeeHistory = signal<Array<Record<string, unknown>>>([]);
  historyDraft = { changeType: 'position', effectiveDate: '', reason: '', oldValue: '', newValue: '' };
  contractDraft = { employee_id: '', contract_type: 'PKWT', start_date: '', end_date: '', notes: '' };
  profileDraft = { email: '', phone: '', reason: '' };
  serviceDraft = { category: 'surat_keterangan', subject: '', description: '' };
  contactDraft = { contactType: 'emergency', fullName: '', relationship: '', phone: '', email: '', isPrimary: false };
  fieldDraft = { fieldKey: '', label: '', entityType: 'employee', valueType: 'text', options: [] as string[], isSensitive: false };
  retentionDraft = { documentType: '', retentionMonths: 60, archiveAfterExit: true, deleteAfterRetention: false };
  recognitionDraft = { toEmployeeId: '', title: '', message: '', visibility: 'team' };
  policyDraft = { policyKey: '', version: '' };

  async ngOnInit(): Promise<void> {
    this.activeTab.set(this.isAdmin() ? 'directory' : 'self');
    await this.reload();
  }

  logout(): void {
    this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']), error: () => void this.router.navigate(['/login']) });
  }
  async reload(): Promise<void> {
    this.busy.set(true); this.error.set('');
    try {
      if (this.isAdmin()) {
        const [directory, contracts, expiring, requests, tickets, customFields, retentionPolicies, recognitions] = await Promise.all([
          firstValueFrom(this.api.directory(this.search)), firstValueFrom(this.api.contracts()),
          firstValueFrom(this.api.expiringContracts()), firstValueFrom(this.api.profileRequests(true)),
          firstValueFrom(this.api.serviceRequests(true)), firstValueFrom(this.api.customFields()),
          firstValueFrom(this.api.retentionPolicies()), firstValueFrom(this.api.recognitions()),
        ]);
        this.employees.set(directory.data); this.contracts.set(contracts); this.expiring.set(expiring);
        this.profileRequests.set(requests); this.serviceRequests.set(tickets);
        this.customFields.set(customFields); this.retentionPolicies.set(retentionPolicies); this.recognitions.set(recognitions);
      } else {
        const [requests, tickets, contacts, policyAcknowledgements, colleagues] = await Promise.all([
          firstValueFrom(this.api.profileRequests()), firstValueFrom(this.api.serviceRequests()), firstValueFrom(this.api.contacts()),
          firstValueFrom(this.api.policyAcknowledgements()), firstValueFrom(this.api.colleagues()),
        ]);
        this.profileRequests.set(requests); this.serviceRequests.set(tickets); this.contacts.set(contacts); this.policyAcknowledgements.set(policyAcknowledgements); this.colleagues.set(colleagues);
      }
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'Gagal memuat data HRIS'); }
    finally { this.busy.set(false); }
  }
  async createContract(): Promise<void> {
    this.busy.set(true); this.error.set('');
    try { await firstValueFrom(this.api.createContract(this.contractDraft)); this.success.set('Kontrak berhasil dicatat.'); this.contractDraft = { employee_id: '', contract_type: 'PKWT', start_date: '', end_date: '', notes: '' }; await this.reload(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Kontrak gagal disimpan'); }
    finally { this.busy.set(false); }
  }
  async decide(request: HrisProfileRequest, decision: 'approved' | 'rejected'): Promise<void> {
    this.busy.set(true);
    try { await firstValueFrom(this.api.decideProfileChange(request.id, decision)); this.success.set(`Permintaan ${decision === 'approved' ? 'disetujui' : 'ditolak'}.`); await this.reload(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Keputusan gagal disimpan'); }
    finally { this.busy.set(false); }
  }
  async submitProfileChange(): Promise<void> {
    this.busy.set(true); this.error.set('');
    try {
      const proposedData = Object.fromEntries(Object.entries({ email: this.profileDraft.email, phone: this.profileDraft.phone }).filter(([, value]) => value.trim()));
      if (!Object.keys(proposedData).length) throw new Error('Isi email atau nomor telepon yang ingin diperbarui.');
      await firstValueFrom(this.api.submitProfileChange({ proposedData, reason: this.profileDraft.reason }));
      this.success.set('Perubahan profil dikirim ke HR untuk persetujuan.'); this.profileDraft = { email: '', phone: '', reason: '' }; await this.reload();
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'Permintaan profil gagal dikirim'); }
    finally { this.busy.set(false); }
  }
  async submitTicket(): Promise<void> {
    this.busy.set(true); this.error.set('');
    try { await firstValueFrom(this.api.createServiceRequest(this.serviceDraft)); this.success.set('Permintaan HR berhasil dikirim.'); this.serviceDraft = { category: 'surat_keterangan', subject: '', description: '' }; await this.reload(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Permintaan gagal dikirim'); }
    finally { this.busy.set(false); }
  }
  async addContact(): Promise<void> {
    this.busy.set(true); this.error.set('');
    try { await firstValueFrom(this.api.createContact(this.contactDraft)); this.success.set('Kontak berhasil ditambahkan.'); this.contactDraft = { contactType: 'emergency', fullName: '', relationship: '', phone: '', email: '', isPrimary: false }; await this.reload(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Kontak gagal disimpan'); }
    finally { this.busy.set(false); }
  }
  async resolveTicket(ticket: HrisServiceRequest): Promise<void> {
    this.busy.set(true);
    try { await firstValueFrom(this.api.updateServiceRequest(ticket.id, { status: 'resolved', resolution: 'Diselesaikan oleh HR' })); await this.reload(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Tiket gagal diperbarui'); }
    finally { this.busy.set(false); }
  }
  async createCustomField(): Promise<void> {
    this.busy.set(true);
    try { await firstValueFrom(this.api.createCustomField(this.fieldDraft)); this.fieldDraft = { fieldKey: '', label: '', entityType: 'employee', valueType: 'text', options: [], isSensitive: false }; this.success.set('Field tambahan dibuat.'); await this.reload(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Field gagal dibuat'); }
    finally { this.busy.set(false); }
  }
  async saveRetention(): Promise<void> {
    this.busy.set(true);
    try { await firstValueFrom(this.api.saveRetentionPolicy(this.retentionDraft)); this.success.set('Aturan retensi disimpan.'); this.retentionDraft = { documentType: '', retentionMonths: 60, archiveAfterExit: true, deleteAfterRetention: false }; await this.reload(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Aturan retensi gagal disimpan'); }
    finally { this.busy.set(false); }
  }
  async sendRecognition(): Promise<void> {
    this.busy.set(true);
    try { await firstValueFrom(this.api.createRecognition(this.recognitionDraft)); this.success.set('Apresiasi dikirim.'); this.recognitionDraft = { toEmployeeId: '', title: '', message: '', visibility: 'team' }; await this.reload(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Apresiasi gagal dikirim'); }
    finally { this.busy.set(false); }
  }
  async acknowledgePolicy(): Promise<void> {
    this.busy.set(true);
    try { await firstValueFrom(this.api.acknowledgePolicy(this.policyDraft)); this.success.set('Konfirmasi kebijakan tercatat.'); this.policyDraft = { policyKey: '', version: '' }; await this.reload(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Konfirmasi kebijakan gagal'); }
    finally { this.busy.set(false); }
  }
  async searchDirectory(): Promise<void> { await this.reload(); }
  async openHistory(employee: EmployeeDirectoryRecord): Promise<void> {
    this.selectedEmployee.set(employee);
    try { this.employeeHistory.set(await firstValueFrom(this.api.history(employee.id))); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Riwayat karyawan gagal dimuat'); }
  }
  async recordHistory(): Promise<void> {
    const employee = this.selectedEmployee();
    if (!employee) return;
    this.busy.set(true);
    try {
      const oldValue = this.historyDraft.oldValue ? JSON.parse(this.historyDraft.oldValue) : {};
      const newValue = this.historyDraft.newValue ? JSON.parse(this.historyDraft.newValue) : {};
      await firstValueFrom(this.api.recordHistory({ employeeId: employee.id, changeType: this.historyDraft.changeType,
        effectiveDate: this.historyDraft.effectiveDate || undefined, reason: this.historyDraft.reason, oldValue, newValue }));
      this.historyDraft = { changeType: 'position', effectiveDate: '', reason: '', oldValue: '', newValue: '' };
      await this.openHistory(employee); this.success.set('Riwayat perubahan berhasil dicatat.');
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'Riwayat gagal dicatat'); }
    finally { this.busy.set(false); }
  }
}
