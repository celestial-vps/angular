import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, JsonPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisGovernanceApiService, HrisGovernanceAnalytics, HrisGovernanceRecord } from '../../../../core/data-access/hris-governance-api.service';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';

const RECORD_TYPES = [
  ['vacant_position','Posisi kosong'],['employment_status_change','Perubahan status kerja'],['probation_review','Evaluasi masa percobaan'],
  ['document_archive','Arsip dokumen'],['recruitment_request','Kebutuhan tenaga kerja'],['interview_scorecard','Rubrik wawancara'],
  ['interview_schedule','Jadwal wawancara'],['candidate_pool','Talent pool kandidat'],['onboarding_task','Checklist onboarding'],
  ['onboarding_survey','Survei onboarding'],['mentor_assignment','Mentor/buddy'],['performance_goal','Target kinerja'],
  ['performance_cycle','Siklus evaluasi'],['self_review','Penilaian mandiri'],['peer_feedback','Umpan balik rekan'],
  ['one_on_one','Catatan one-on-one'],['performance_improvement','Rencana perbaikan kinerja'],['talent_review','Pemetaan talenta'],
  ['succession_plan','Rencana suksesi'],['career_path','Jalur karier'],['training_resource','Materi pelatihan'],
  ['learning_record','Jam belajar'],['engagement_survey','Survei keterlibatan'],['survey_response','Jawaban survei'],
  ['suggestion','Kotak saran'],['announcement','Pengumuman'],['policy_version','Versi kebijakan'],['faq','FAQ HR'],
  ['whistle_report','Pelaporan pelanggaran'],['employee_relations_case','Kasus hubungan karyawan'],['offboarding_task','Checklist offboarding'],
  ['asset_return','Pengembalian aset'],['exit_interview','Wawancara keluar'],['access_revocation','Pencabutan akses'],
  ['sensitive_access_request','Permintaan akses sementara'],['internal_form','Formulir HR internal'],['profile_validation','Validasi profil'],
  ['leave_cover','Pengganti tugas cuti'],['schedule_swap','Permintaan tukar jadwal'],['shift_rotation','Pola rotasi shift'],
  ['organization_simulation','Simulasi struktur organisasi'],['structure_review','Versi bagan organisasi'],['span_review','Rentang kendali manajer'],['layer_review','Analisis lapisan organisasi'],
  ['position_rotation','Rotasi jabatan'],['temporary_assignment','Penugasan sementara'],['internal_mobility','Minat mutasi internal'],['internal_candidate_match','Kandidat internal untuk posisi'],
  ['cross_branch_transfer','Mutasi lintas cabang'],['role_tenure_review','Masa kerja pada jabatan'],['level_equity_review','Kesetaraan jenjang'],['critical_position','Posisi kritis'],
  ['career_plan','Rencana karier'],['availability_schedule','Ketersediaan kerja'],['remote_work','Kerja jarak jauh'],['temporary_location','Perubahan lokasi sementara'],
  ['weekly_hours_review','Ringkasan jam kerja'],['schedule_change','Perubahan jadwal'],['overtime_limit','Batas jam kerja'],['part_time_availability','Jadwal paruh waktu'],
  ['holiday_exception','Hari kerja khusus'],['attendance_conformance','Kesesuaian jadwal dan presensi'],['workplace_incident','Insiden keselamatan kerja'],['incident_investigation','Investigasi insiden'],
  ['ppe_assignment','Peminjaman alat pelindung'],['health_check','Pemeriksaan kesehatan'],['work_restriction','Pembatasan kerja'],['absence_review','Analisis absensi'],
  ['offer_approval','Persetujuan penawaran kerja'],['candidate_comparison','Perbandingan kandidat'],['reference_check','Pemeriksaan referensi'],['recruitment_source','Sumber kandidat'],
  ['funnel_analysis','Analisis tahapan rekrutmen'],['opening_closure','Alasan penutupan lowongan'],['reboarding','Orientasi ulang'],['onboarding_commitment','Komitmen onboarding'],
  ['probation_reminder','Pengingat evaluasi probation'],['kpi_indicator','Indikator kinerja jabatan'],['kpi_weight','Bobot target'],['performance_reminder','Pengingat evaluasi kinerja'],
  ['target_change','Perubahan target'],['evaluation_response','Tanggapan evaluasi'],['calibration','Kalibrasi penilaian'],['achievement','Capaian kerja'],
  ['annual_learning_plan','Rencana belajar tahunan'],['internal_class','Kelas internal'],['training_attendance','Kehadiran pelatihan'],['training_evaluation','Evaluasi pelatihan'],
  ['certificate_reimbursement','Penggantian biaya sertifikasi'],['award_nomination','Nominasi penghargaan'],['pulse_survey','Survei berkala'],['survey_follow_up','Tindak lanjut survei'],
  ['scheduled_announcement','Pengumuman terjadwal'],['announcement_ack','Konfirmasi pengumuman'],['faq_version','Versi FAQ'],['ticket_category','Kategori tiket HR'],
  ['ticket_sla','SLA tiket'],['ticket_escalation','Eskalasi tiket'],['ticket_note','Catatan tiket'],['conflict_declaration','Deklarasi konflik kepentingan'],
  ['internal_obligation','Kalender kewajiban HR'],['hr_template','Template HR'],['data_quality_task','Perbaikan kualitas data']
] as const;

@Component({ selector: 'app-hris-governance-page', standalone: true, imports: [CurrencyPipe, DatePipe, JsonPipe, FormsModule, UiAdminShell],
  templateUrl: './governance-page.html', styleUrl: './governance-page.scss', changeDetection: ChangeDetectionStrategy.OnPush })
export class HrisGovernancePage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = inject(HrisGovernanceApiService);
  protected readonly types = RECORD_TYPES;
  protected readonly records = signal<HrisGovernanceRecord[]>([]);
  protected readonly analytics = signal<HrisGovernanceAnalytics | null>(null);
  protected readonly jobCatalog = signal<Record<string, unknown>>({});
  protected readonly competencyGaps = signal<Array<Record<string, unknown>>>([]);
  protected readonly accessRequests = signal<Array<Record<string, unknown>>>([]);
  protected readonly organization = signal<Record<string, unknown>>({});
  protected readonly organizationSimulation = signal<Record<string, unknown> | null>(null);
  protected readonly organizationSnapshots = signal<Array<Record<string,unknown>>>([]);
  protected readonly recruitment = signal<Record<string, unknown>>({});
  protected readonly cycles = signal<Array<Record<string, unknown>>>([]);
  protected readonly surveys = signal<Array<Record<string, unknown>>>([]);
  protected readonly slaTickets = signal<Array<Record<string, unknown>>>([]);
  protected readonly incidents = signal<Array<Record<string, unknown>>>([]);
  protected readonly healthRecords = signal<Array<Record<string, unknown>>>([]);
  protected readonly certifications = signal<Array<Record<string, unknown>>>([]);
  protected readonly trainingReimbursements = signal<Array<Record<string, unknown>>>([]);
  protected readonly formTemplates = signal<Array<Record<string, unknown>>>([]);
  protected readonly internalCandidates = signal<Array<Record<string, unknown>>>([]);
  protected readonly internalInterests = signal<Array<Record<string, unknown>>>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly isAdmin = signal(typeof window !== 'undefined' && window.location.pathname.startsWith('/admin/'));
  protected readonly selectedType = signal<string>('performance_goal');
  protected draft = { title: '', employeeId: '', subjectEmployeeId: '', dueAt: '', visibility: 'restricted', payload: '{\n  \n}' };
  protected competencyDraft = { code: '', name: '', category: 'general', description: '' };
  protected levelDraft = { code: '', name: '', rank: 1, description: '' };
  protected familyDraft = { code: '', name: '', description: '' };
  protected matrixDraft = { positionId: '', competenciesJson: '[]' };
  protected assessmentDraft = { employeeId: '', competencyId: '', level: 1, evidence: '' };
  protected accessDraft = { scope: '', startsAt: '', expiresAt: '', reason: '' };
  protected simulationJson = '[]';
  protected snapshotDraft = { versionName: '', changeSummary: '' };
  protected assessmentInput = { candidateId: '', stage: 'interview', interviewerEmployeeId: '', totalScore: '', recommendation: 'pending', privateNotes: '', rubric: '{\n  \n}' };
  protected cycleDraft = { code: '', name: '', startsOn: '', endsOn: '', configuration: '{}' };
  protected surveyDraft = { code: '', title: '', anonymous: true, recurrence: 'once', questions: '[]' };
  protected surveyAnswerJson = '{}';
  protected incidentDraft = { occurredAt: '', incidentType: 'workplace', severity: 'moderate', description: '', employeeId: '', branchId: '' };
  protected reimbursementDraft = { courseName: '', examName: '', amount: 0, reason: '' };
  protected healthDraft = { employeeId: '', checkType: '', dueOn: '', restrictionNote: '' };
  protected certificationDraft = { employeeId: '', name: '', issuingBody: '', certificateNumber: '', issuedOn: '', expiresOn: '' };
  protected templateDraft = { code: '', title: '', formSchema: '{}', approvalSteps: '[]' };
  protected openingId = '';
  protected interestDraft = { openingId: '', statement: '' };
  protected readonly labels = new Map(RECORD_TYPES.map(([key, label]) => [key, label]));
  ngOnInit(): void { if(!this.isAdmin()) this.selectedType.set('suggestion'); this.refresh(); this.api.surveys(!this.isAdmin()).subscribe({next:x=>this.surveys.set(x),error:e=>this.fail(e)}); if (this.isAdmin()) { this.api.analytics().subscribe({ next: x => this.analytics.set(x), error: e => this.fail(e) }); this.loadCompetencies(); this.loadAccessRequests(); this.loadOperations(); } }
  protected loadOperations(): void {
    this.api.organizationOverview().subscribe({next:x=>this.organization.set(x),error:e=>this.fail(e)});
    this.api.organizationSnapshots().subscribe({next:x=>this.organizationSnapshots.set(x),error:e=>this.fail(e)});
    this.api.recruitmentAnalytics().subscribe({next:x=>this.recruitment.set(x),error:e=>this.fail(e)});
    this.api.performanceCycles().subscribe({next:x=>this.cycles.set(x),error:e=>this.fail(e)});
    this.api.surveys().subscribe({next:x=>this.surveys.set(x),error:e=>this.fail(e)});
    this.api.serviceSla().subscribe({next:x=>this.slaTickets.set(x),error:e=>this.fail(e)});
    this.api.safetyIncidents().subscribe({next:x=>this.incidents.set(x),error:e=>this.fail(e)});
    this.api.healthChecks().subscribe({next:x=>this.healthRecords.set(x),error:e=>this.fail(e)});
    this.api.certifications().subscribe({next:x=>this.certifications.set(x),error:e=>this.fail(e)});
    this.api.trainingReimbursements().subscribe({next:x=>this.trainingReimbursements.set(x),error:e=>this.fail(e)});
    this.api.internalFormTemplates().subscribe({next:x=>this.formTemplates.set(x),error:e=>this.fail(e)});
    this.api.internalInterests().subscribe({next:x=>this.internalInterests.set(x),error:e=>this.fail(e)});
  }
  protected loadCompetencies(): void {
    this.api.jobCatalog().subscribe({ next: x => this.jobCatalog.set(x), error: e => this.fail(e) });
    this.api.competencyGaps().subscribe({ next: x => this.competencyGaps.set(x), error: e => this.fail(e) });
  }
  protected saveCompetency(): void {
    this.api.saveCompetency(this.competencyDraft).subscribe({ next: () => { this.success.set('Kompetensi tersimpan.'); this.competencyDraft = { code: '', name: '', category: 'general', description: '' }; this.loadCompetencies(); }, error: e => this.fail(e) });
  }
  protected saveLevel(): void { this.api.saveJobLevel(this.levelDraft).subscribe({ next: () => { this.success.set('Jenjang jabatan tersimpan.'); this.levelDraft={code:'',name:'',rank:1,description:''}; this.loadCompetencies(); }, error: e => this.fail(e) }); }
  protected saveFamily(): void { this.api.saveJobFamily(this.familyDraft).subscribe({ next: () => { this.success.set('Keluarga jabatan tersimpan.'); this.familyDraft={code:'',name:'',description:''}; this.loadCompetencies(); }, error: e => this.fail(e) }); }
  protected saveMatrix(): void {
    try { const list=JSON.parse(this.matrixDraft.competenciesJson) as Array<{competencyId:string;requiredLevel:number}>;
      this.api.setPositionCompetencies(this.matrixDraft.positionId,list).subscribe({next:()=>{this.success.set('Matriks kompetensi jabatan disimpan.');this.loadCompetencies();},error:e=>this.fail(e)});
    } catch { this.error.set('Matriks harus berupa JSON array berisi competencyId dan requiredLevel.'); }
  }
  protected assessCompetency(): void { this.api.assessCompetency(this.assessmentDraft).subscribe({next:()=>{this.success.set('Penilaian kompetensi tersimpan.');this.loadCompetencies();},error:e=>this.fail(e)}); }
  protected simulateOrganization(): void { try { this.api.simulateOrganization({changes:JSON.parse(this.simulationJson)}).subscribe({next:x=>this.organizationSimulation.set(x),error:e=>this.fail(e)}); } catch { this.error.set('Perubahan simulasi harus berupa JSON array.'); } }
  protected saveOrganizationSnapshot(): void { this.api.saveOrganizationSnapshot(this.snapshotDraft).subscribe({next:()=>{this.success.set('Versi struktur organisasi tersimpan.');this.snapshotDraft={versionName:'',changeSummary:''};},error:e=>this.fail(e)}); }
  protected decideSnapshot(row:Record<string,unknown>,decision:string):void {this.api.decideOrganizationSnapshot(String(row['id']),decision).subscribe({next:()=>this.loadOperations(),error:e=>this.fail(e)});}
  protected applySnapshot(row:Record<string,unknown>):void {this.api.applyOrganizationSnapshot(String(row['id'])).subscribe({next:()=>this.loadOperations(),error:e=>this.fail(e)});}
  protected submitCandidateAssessment(): void { try { const rubric=JSON.parse(this.assessmentInput.rubric) as Record<string,unknown>;this.api.createCandidateAssessment({...this.assessmentInput,totalScore:this.assessmentInput.totalScore?Number(this.assessmentInput.totalScore):null,rubric}).subscribe({next:()=>this.success.set('Penilaian kandidat tersimpan.'),error:e=>this.fail(e)}); }catch{this.error.set('Rubrik wawancara harus berupa JSON object.');} }
  protected saveCycle(): void { try {this.api.createPerformanceCycle({...this.cycleDraft,configuration:JSON.parse(this.cycleDraft.configuration)}).subscribe({next:()=>{this.success.set('Siklus kinerja dibuat.');this.loadOperations();},error:e=>this.fail(e)});}catch{this.error.set('Konfigurasi siklus harus berupa JSON.');} }
  protected setCycleStatus(cycle:Record<string,unknown>,status:string):void {this.api.setPerformanceCycleStatus(String(cycle['id']),status).subscribe({next:()=>this.loadOperations(),error:e=>this.fail(e)});}
  protected createSurvey():void {try{this.api.createSurvey({...this.surveyDraft,questions:JSON.parse(this.surveyDraft.questions)}).subscribe({next:()=>{this.success.set('Survei disimpan sebagai draft.');this.loadOperations();},error:e=>this.fail(e)});}catch{this.error.set('Daftar pertanyaan harus berupa JSON array.');}}
  protected setSurveyStatus(survey:Record<string,unknown>,status:string):void {this.api.setSurveyStatus(String(survey['id']),status).subscribe({next:()=>this.loadOperations(),error:e=>this.fail(e)});}
  protected answerSurvey(survey:Record<string,unknown>):void {try{this.api.answerSurvey(String(survey['id']),JSON.parse(this.surveyAnswerJson) as Record<string,unknown>).subscribe({next:()=>this.success.set('Jawaban survei terkirim.'),error:e=>this.fail(e)});}catch{this.error.set('Jawaban survei harus berupa JSON object.');}}
  protected reportIncident():void {const input={...this.incidentDraft,occurredAt:new Date(this.incidentDraft.occurredAt).toISOString()};this.api.reportSafetyIncident(input).subscribe({next:()=>{this.success.set('Laporan insiden tersimpan.');if(this.isAdmin())this.api.safetyIncidents().subscribe(x=>this.incidents.set(x));},error:e=>this.fail(e)});}
  protected requestReimbursement():void {this.api.requestTrainingReimbursement(this.reimbursementDraft).subscribe({next:()=>this.success.set('Permintaan reimbursement sertifikasi terkirim.'),error:e=>this.fail(e)});}
  protected reviewTrainingReimbursement(row:Record<string,unknown>,status:string):void {this.api.decideTrainingReimbursement(String(row['id']),status).subscribe({next:()=>this.loadOperations(),error:e=>this.fail(e)});}
  protected scheduleHealthCheck():void {this.api.createHealthCheck(this.healthDraft).subscribe({next:()=>{this.success.set('Pemeriksaan kesehatan dijadwalkan.');this.loadOperations();},error:e=>this.fail(e)});}
  protected addCertification():void {this.api.createCertification(this.certificationDraft).subscribe({next:()=>{this.success.set('Sertifikasi dicatat.');this.loadOperations();},error:e=>this.fail(e)});}
  protected saveFormTemplate():void {try{this.api.createInternalFormTemplate({...this.templateDraft,formSchema:JSON.parse(this.templateDraft.formSchema),approvalSteps:JSON.parse(this.templateDraft.approvalSteps)}).subscribe({next:()=>{this.success.set('Template formulir internal disimpan.');this.loadOperations();},error:e=>this.fail(e)});}catch{this.error.set('Skema dan alur persetujuan harus berupa JSON yang valid.');}}
  protected loadInternalCandidates():void {if(this.openingId)this.api.internalCandidates(this.openingId).subscribe({next:x=>this.internalCandidates.set(x),error:e=>this.fail(e)});}
  protected expressInterest():void {this.api.expressInternalInterest(this.interestDraft.openingId,this.interestDraft.statement).subscribe({next:()=>{this.success.set('Minat untuk posisi internal dicatat.');this.interestDraft={openingId:'',statement:''};},error:e=>this.fail(e)});}
  protected decideInterest(item:Record<string,unknown>,status:string):void {this.api.decideInternalInterest(String(item['id']),status).subscribe({next:()=>this.loadOperations(),error:e=>this.fail(e)});}
  protected requestAccess(): void {
    const input={...this.accessDraft,startsAt:new Date(this.accessDraft.startsAt).toISOString(),expiresAt:new Date(this.accessDraft.expiresAt).toISOString()};
    this.api.requestTemporaryAccess(input).subscribe({ next: () => { this.success.set('Permintaan akses sementara dikirim untuk ditinjau.'); this.accessDraft = { scope: '', startsAt: '', expiresAt: '', reason: '' }; }, error: e => this.fail(e) });
  }
  protected loadAccessRequests(): void { this.api.temporaryAccessRequests().subscribe({ next: x => this.accessRequests.set(x), error: e => this.fail(e) }); }
  protected decideAccess(item: Record<string, unknown>, status: string): void {
    this.api.decideTemporaryAccess(String(item['id']),status).subscribe({ next: () => { this.success.set('Status permintaan akses diperbarui.'); this.loadAccessRequests(); }, error: e => this.fail(e) });
  }
  protected refresh(): void { this.api.list({ recordType: this.selectedType() }).subscribe({ next: x => this.records.set(x), error: e => this.fail(e) }); }
  protected changeType(value: string): void { this.selectedType.set(value); this.refresh(); }
  protected submit(): void {
    this.busy.set(true); this.error.set('');
    let payload: Record<string, unknown>;
    try { payload = JSON.parse(this.draft.payload || '{}') as Record<string, unknown>; }
    catch { this.busy.set(false); this.error.set('Payload harus berupa JSON yang valid.'); return; }
    this.api.create({ recordType: this.selectedType(), title: this.draft.title, employeeId: this.draft.employeeId || undefined,
      subjectEmployeeId: this.draft.subjectEmployeeId || undefined, dueAt: this.draft.dueAt || undefined,
      visibility: this.draft.visibility, payload }).subscribe({ next: () => { this.busy.set(false); this.success.set('Data HR tersimpan.'); this.draft = { ...this.draft, title: '', payload: '{\n  \n}' }; this.refresh(); }, error: e => this.fail(e) });
  }
  protected decide(record: HrisGovernanceRecord, status: string): void {
    this.api.decide(record.id, status).subscribe({ next: () => { this.success.set('Status diperbarui.'); this.refresh(); }, error: e => this.fail(e) });
  }
  protected label(key: string): string { return this.labels.get(key as never) || key; }
  protected json(value: unknown): string { return JSON.stringify(value ?? {}, null, 2); }
  protected dateValue(row: Record<string, unknown>, field: string): string | number | Date | null {
    const value = row[field];
    return typeof value === 'string' || typeof value === 'number' || value instanceof Date ? value : null;
  }
  protected numberValue(row: Record<string, unknown>, field: string): number | null {
    const value = row[field];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }
  private fail(error: unknown): void { this.busy.set(false); this.error.set(error instanceof Error ? error.message : 'Permintaan gagal diproses.'); }

  protected logout(): void {
    this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']), error: () => void this.router.navigate(['/login']) });
  }
}
