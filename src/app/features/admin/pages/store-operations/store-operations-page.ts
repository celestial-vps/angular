import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { EquipmentApiService } from '../../../../core/data-access/equipment-api.service';
import { StoreOperationsApiService } from '../../../../core/data-access/store-operations-api.service';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { Equipment } from '../../domain/models/equipment.models';
import {
  StoreOperationsChecklist,
  StoreOperationsChecklistChecks,
  StoreOperationsChecklistMetrics,
  StoreOperationsIncident,
  StoreOperationsPeriodType,
  StoreOperationsTask,
  StoreWasteEntry,
  StoreTemperatureLog,
  StoreCleanlinessLog,
  StoreAssetHandover,
  EquipmentMaintenanceRecord,
} from '../../../../shared/models/store-operations.models';
import { User } from '../../../../shared/models/identity.models';
import { InventoryWarehouse } from '../../domain/models/inventory.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiBadge } from '../../../../shared/ui/badge/ui-badge';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiButtonDirective } from '../../../../shared/ui/button/ui-button.directive';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

type OperationsTab = 'checklist' | 'tasks' | 'incidents' | 'maintenance' | 'waste' | 'temperature' | 'cleanliness' | 'handovers';

const today = (): string => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const emptyChecks = (): StoreOperationsChecklistChecks => ({
  cashReviewed: false,
  stockReviewed: false,
  purchasesReviewed: false,
  journalsReviewed: false,
});

const localEndOfDay = (date: string): string => new Date(`${date}T23:59:59`).toISOString();

interface TaskDraft {
  title: string;
  description: string;
  assignedTo: string;
  dueDate: string;
}

interface IncidentDraft {
  category: StoreOperationsIncident['category'];
  severity: StoreOperationsIncident['severity'];
  title: string;
  description: string;
  occurredAt: string;
  assignedTo: string;
  evidenceUrl: string;
}

interface MaintenanceDraft {
  equipmentId: string;
  serviceDate: string;
  nextServiceDate: string;
  maintenanceType: EquipmentMaintenanceRecord['maintenanceType'];
  serviceProvider: string;
  cost: string;
  notes: string;
}

interface WasteDraft {
  category: StoreWasteEntry['category'];
  itemName: string;
  quantity: string;
  unit: string;
  estimatedCost: string;
  occurredAt: string;
  notes: string;
}

interface TemperatureDraft {
  area: string;
  temperatureCelsius: number | null;
  minimumCelsius: number;
  maximumCelsius: number;
  notes: string;
}

interface CleanlinessDraft {
  area: string;
  condition: StoreCleanlinessLog['condition'];
  notes: string;
}

interface AssetHandoverDraft {
  assetType: StoreAssetHandover['assetType'];
  assetLabel: string;
  handedTo: string;
  handoverNote: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell, UiBadge, UiButton, UiButtonDirective, UiFormField, UiSpinner],
  selector: 'app-store-operations-page',
  templateUrl: './store-operations-page.html',
})
export class StoreOperationsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = inject(StoreOperationsApiService);
  private readonly equipmentApi = inject(EquipmentApiService);
  private readonly pos = inject(POS_REPOSITORY);
  protected readonly formatMoney = formatMoney;

  protected readonly tabs: Array<{ id: OperationsTab; label: string }> = [
    { id: 'checklist', label: 'Tutup hari/bulan' },
    { id: 'tasks', label: 'Tugas cabang' },
    { id: 'incidents', label: 'Insiden' },
    { id: 'maintenance', label: 'Pemeliharaan aset' },
    { id: 'waste', label: 'Limbah & kemasan' },
    { id: 'temperature', label: 'Suhu penyimpanan' },
    { id: 'cleanliness', label: 'Kebersihan' },
    { id: 'handovers', label: 'Kunci & aset akses' },
  ];
  protected readonly activeTab = signal<OperationsTab>('checklist');
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly selectedWarehouseId = signal('');
  protected readonly users = signal<User[]>([]);
  protected readonly equipment = signal<Equipment[]>([]);
  protected readonly tasks = signal<StoreOperationsTask[]>([]);
  protected readonly incidents = signal<StoreOperationsIncident[]>([]);
  protected readonly maintenance = signal<EquipmentMaintenanceRecord[]>([]);
  protected readonly wasteEntries = signal<StoreWasteEntry[]>([]);
  protected readonly temperatureLogs = signal<StoreTemperatureLog[]>([]);
  protected readonly cleanlinessLogs = signal<StoreCleanlinessLog[]>([]);
  protected readonly assetHandovers = signal<StoreAssetHandover[]>([]);
  protected readonly checklist = signal<StoreOperationsChecklist | null>(null);
  protected readonly checklistMetrics = signal<StoreOperationsChecklistMetrics | null>(null);
  protected readonly checklistChecks = signal<StoreOperationsChecklistChecks>(emptyChecks());
  protected readonly checklistNotes = signal('');
  protected readonly checklistPeriodType = signal<StoreOperationsPeriodType>('day');
  protected readonly checklistDate = signal(today());
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly busyId = signal('');
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly taskCompletionId = signal('');
  protected readonly taskCompletionNote = signal('');
  protected readonly taskCompletionEvidenceUrl = signal('');
  protected readonly incidentResolutionId = signal('');
  protected readonly incidentResolutionNote = signal('');

  protected readonly taskDraft = signal<TaskDraft>({
    title: '',
    description: '',
    assignedTo: '',
    dueDate: '',
  });
  protected readonly incidentDraft = signal<IncidentDraft>({
    category: 'other' as StoreOperationsIncident['category'],
    severity: 'medium' as StoreOperationsIncident['severity'],
    title: '',
    description: '',
    occurredAt: today(),
    assignedTo: '',
    evidenceUrl: '',
  });
  protected readonly maintenanceDraft = signal<MaintenanceDraft>({
    equipmentId: '',
    serviceDate: today(),
    nextServiceDate: '',
    maintenanceType: 'scheduled' as 'scheduled' | 'repair' | 'inspection',
    serviceProvider: '',
    cost: '0',
    notes: '',
  });
  protected readonly wasteDraft = signal<WasteDraft>({
    category: 'packaging' as StoreWasteEntry['category'],
    itemName: '',
    quantity: '',
    unit: '',
    estimatedCost: '0',
    occurredAt: today(),
    notes: '',
  });
  protected readonly temperatureDraft = signal<TemperatureDraft>({
    area: '', temperatureCelsius: null, minimumCelsius: 0, maximumCelsius: 5, notes: '',
  });
  protected readonly cleanlinessDraft = signal<CleanlinessDraft>({ area: '', condition: 'clean', notes: '' });
  protected readonly assetHandoverDraft = signal<AssetHandoverDraft>({ assetType: 'key', assetLabel: '', handedTo: '', handoverNote: '' });
  protected readonly assetReturnNotes = signal<Record<string, string>>({});

  ngOnInit(): void {
    this.loadReferences();
  }

  protected selectTab(tab: OperationsTab): void {
    this.activeTab.set(tab);
  }

  protected selectWarehouse(id: string): void {
    this.selectedWarehouseId.set(id);
    this.loadLists();
    this.loadChecklist();
  }

  protected updateTemperatureDraft(field: keyof TemperatureDraft, value: string | number | null): void {
    this.temperatureDraft.update((current) => ({ ...current, [field]: value } as TemperatureDraft));
  }

  protected updateCleanlinessDraft(field: keyof CleanlinessDraft, value: string): void {
    this.cleanlinessDraft.update((current) => ({ ...current, [field]: value } as CleanlinessDraft));
  }

  protected updateTaskDraft<K extends keyof TaskDraft>(key: K, value: TaskDraft[K]): void {
    this.taskDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateIncidentDraft<K extends keyof IncidentDraft>(key: K, value: IncidentDraft[K]): void {
    this.incidentDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateMaintenanceDraft<K extends keyof MaintenanceDraft>(key: K, value: MaintenanceDraft[K]): void {
    this.maintenanceDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected updateWasteDraft<K extends keyof WasteDraft>(key: K, value: WasteDraft[K]): void {
    this.wasteDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected setChecklistType(periodType: StoreOperationsPeriodType): void {
    this.checklistPeriodType.set(periodType);
    this.loadChecklist();
  }

  protected setChecklistDate(date: string): void {
    this.checklistDate.set(date);
    this.loadChecklist();
  }

  protected checklistStart(): string {
    if (this.checklistPeriodType() === 'day') return this.checklistDate();
    return `${this.checklistDate().slice(0, 7)}-01`;
  }

  protected checklistEnd(): string {
    if (this.checklistPeriodType() === 'day') return this.checklistDate();
    const [year, month] = this.checklistDate().split('-').map(Number);
    return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  }

  protected setChecklistCheck(key: keyof StoreOperationsChecklistChecks, value: boolean): void {
    this.checklistChecks.update((checks) => ({ ...checks, [key]: value }));
  }

  protected checklistBlocked(): string[] {
    const metrics = this.checklistMetrics();
    if (!metrics) return [];
    const documentedExceptions = this.checklistChecks().cashReviewed
      && this.checklistChecks().purchasesReviewed
      && Boolean(this.checklistNotes().trim());
    return [
      metrics.openShifts ? `${metrics.openShifts} shift kasir masih terbuka` : '',
      metrics.unreconciledShifts && !documentedExceptions
        ? `${metrics.unreconciledShifts} shift memiliki selisih kas yang perlu ditinjau dan dicatat`
        : '',
      metrics.pendingApprovals ? `${metrics.pendingApprovals} persetujuan stok masih tertunda` : '',
      metrics.openPurchaseOrders && !documentedExceptions
        ? `${metrics.openPurchaseOrders} PO belum selesai; tinjau dan jelaskan di catatan`
        : '',
      metrics.unbalancedJournals ? `${metrics.unbalancedJournals} jurnal tidak seimbang` : '',
    ].filter(Boolean);
  }

  protected saveChecklist(complete = false): void {
    const warehouseId = this.selectedWarehouseId();
    if (!warehouseId) return;
    this.saving.set(true);
    this.clearMessages();
    this.api.saveChecklist({
      warehouseId,
      periodType: this.checklistPeriodType(),
      periodStart: this.checklistStart(),
      periodEnd: this.checklistEnd(),
      checks: this.checklistChecks(),
      notes: this.checklistNotes().trim() || null,
    }).subscribe({
      next: (saved) => {
        this.checklist.set(saved);
        if (complete) {
          this.api.completeChecklist(saved.id).subscribe({
            next: (finished) => {
              this.checklist.set(finished);
              this.saving.set(false);
              this.successMessage.set('Checklist berhasil diselesaikan.');
              this.loadChecklist();
            },
            error: (error: unknown) => this.fail(error, 'Checklist belum dapat diselesaikan.'),
          });
          return;
        }
        this.saving.set(false);
        this.successMessage.set('Checklist tersimpan sebagai draf.');
        this.loadChecklist();
      },
      error: (error: unknown) => this.fail(error, 'Checklist gagal disimpan.'),
    });
  }

  protected createTask(): void {
    const warehouseId = this.selectedWarehouseId();
    const form = this.taskDraft();
    if (!warehouseId || !form.title.trim()) return;
    this.saving.set(true);
    this.clearMessages();
    this.api.createTask({
      warehouseId,
      title: form.title.trim(),
      description: form.description.trim() || null,
      assignedTo: form.assignedTo || null,
      dueAt: form.dueDate ? localEndOfDay(form.dueDate) : null,
    }).subscribe({
      next: () => {
        this.taskDraft.set({ title: '', description: '', assignedTo: '', dueDate: '' });
        this.saved('Tugas cabang berhasil dibuat.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Tugas cabang gagal dibuat.'),
    });
  }

  protected saveTemperatureLog(): void {
    const warehouseId = this.selectedWarehouseId();
    const draft = this.temperatureDraft();
    if (!warehouseId || !draft.area.trim() || draft.temperatureCelsius === null || draft.minimumCelsius >= draft.maximumCelsius) return;
    this.saving.set(true);
    this.clearMessages();
    this.api.createTemperatureLog({
      warehouseId,
      area: draft.area.trim(),
      temperatureCelsius: draft.temperatureCelsius,
      minimumCelsius: draft.minimumCelsius,
      maximumCelsius: draft.maximumCelsius,
      notes: draft.notes.trim() || null,
    }).subscribe({
      next: (reading) => {
        this.temperatureDraft.update((current) => ({ ...current, temperatureCelsius: null, notes: '' }));
        this.saved(reading.withinRange ? 'Catatan suhu berhasil disimpan.' : 'Suhu di luar batas. Catatan disimpan untuk tindak lanjut.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Catatan suhu gagal disimpan.'),
    });
  }

  protected saveCleanlinessLog(): void {
    const warehouseId = this.selectedWarehouseId();
    const draft = this.cleanlinessDraft();
    if (!warehouseId || !draft.area.trim()) return;
    this.saving.set(true);
    this.clearMessages();
    this.api.createCleanlinessLog({
      warehouseId, area: draft.area.trim(), condition: draft.condition, notes: draft.notes.trim() || null,
    }).subscribe({
      next: () => {
        this.cleanlinessDraft.set({ area: '', condition: 'clean', notes: '' });
        this.saved('Pemeriksaan kebersihan berhasil dicatat.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Pemeriksaan kebersihan gagal dicatat.'),
    });
  }

  protected updateAssetHandoverDraft<K extends keyof AssetHandoverDraft>(key: K, value: AssetHandoverDraft[K]): void {
    this.assetHandoverDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected setAssetReturnNote(id: string, value: string): void {
    this.assetReturnNotes.update((notes) => ({ ...notes, [id]: value }));
  }

  protected createAssetHandover(): void {
    const warehouseId = this.selectedWarehouseId();
    const draft = this.assetHandoverDraft();
    if (!warehouseId || !draft.assetLabel.trim() || !draft.handedTo) return;
    this.saving.set(true);
    this.clearMessages();
    this.api.createAssetHandover({
      warehouseId, assetType: draft.assetType, assetLabel: draft.assetLabel.trim(),
      handedTo: draft.handedTo, handoverNote: draft.handoverNote.trim() || null,
    }).subscribe({
      next: () => {
        this.assetHandoverDraft.set({ assetType: 'key', assetLabel: '', handedTo: '', handoverNote: '' });
        this.saved('Serah-terima aset berhasil dicatat.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Serah-terima aset gagal dicatat.'),
    });
  }

  protected returnAssetHandover(handover: StoreAssetHandover): void {
    this.busyId.set(handover.id);
    this.api.returnAssetHandover(handover.id, this.assetReturnNotes()[handover.id]?.trim() || null).subscribe({
      next: () => {
        this.assetReturnNotes.update((notes) => ({ ...notes, [handover.id]: '' }));
        this.saved('Aset berhasil dicatat kembali.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Pengembalian aset gagal dicatat.'),
    });
  }

  protected beginTask(task: StoreOperationsTask): void {
    this.updateTask(task, { status: 'in_progress' });
  }

  protected completeTask(task: StoreOperationsTask): void {
    const note = this.taskCompletionNote().trim();
    if (!note) {
      this.errorMessage.set('Tambahkan catatan bukti penyelesaian sebelum menutup tugas.');
      return;
    }
    this.busyId.set(task.id);
    this.api.updateTask(task.id, {
      status: 'completed',
      completionNote: note,
      evidenceUrl: this.taskCompletionEvidenceUrl().trim() || null,
    }).subscribe({
      next: () => {
        this.taskCompletionId.set('');
        this.taskCompletionNote.set('');
        this.taskCompletionEvidenceUrl.set('');
        this.saved('Tugas berhasil diselesaikan.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Tugas gagal diperbarui.'),
    });
  }

  protected startTaskCompletion(id: string): void {
    this.taskCompletionId.set(id);
    this.taskCompletionNote.set('');
    this.taskCompletionEvidenceUrl.set('');
  }

  protected cancelTaskCompletion(): void {
    this.taskCompletionId.set('');
    this.taskCompletionNote.set('');
    this.taskCompletionEvidenceUrl.set('');
  }

  protected createIncident(): void {
    const warehouseId = this.selectedWarehouseId();
    const form = this.incidentDraft();
    if (!warehouseId || !form.title.trim() || !form.description.trim()) return;
    this.saving.set(true);
    this.clearMessages();
    this.api.createIncident({
      warehouseId,
      category: form.category,
      severity: form.severity,
      title: form.title.trim(),
      description: form.description.trim(),
      occurredAt: localEndOfDay(form.occurredAt),
      assignedTo: form.assignedTo || null,
      evidenceUrl: form.evidenceUrl.trim() || null,
    }).subscribe({
      next: () => {
        this.incidentDraft.set({
          category: 'other',
          severity: 'medium',
          title: '',
          description: '',
          occurredAt: today(),
          assignedTo: '',
          evidenceUrl: '',
        });
        this.saved('Insiden berhasil dicatat.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Insiden gagal dicatat.'),
    });
  }

  protected resolveIncident(incident: StoreOperationsIncident): void {
    const note = this.incidentResolutionNote().trim();
    if (!note) {
      this.errorMessage.set('Catatan penyelesaian insiden wajib diisi.');
      return;
    }
    this.busyId.set(incident.id);
    this.api.resolveIncident(incident.id, note).subscribe({
      next: () => {
        this.incidentResolutionId.set('');
        this.incidentResolutionNote.set('');
        this.saved('Insiden berhasil diselesaikan.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Insiden gagal diperbarui.'),
    });
  }

  protected createMaintenance(): void {
    const warehouseId = this.selectedWarehouseId();
    const form = this.maintenanceDraft();
    if (!warehouseId || !form.equipmentId || !form.serviceDate) return;
    this.saving.set(true);
    this.clearMessages();
    this.api.createMaintenance({
      equipmentId: form.equipmentId,
      warehouseId,
      serviceDate: form.serviceDate,
      nextServiceDate: form.nextServiceDate || null,
      maintenanceType: form.maintenanceType,
      serviceProvider: form.serviceProvider.trim() || null,
      cost: form.cost || '0',
      notes: form.notes.trim() || null,
    }).subscribe({
      next: () => {
        this.maintenanceDraft.set({
          equipmentId: '',
          serviceDate: today(),
          nextServiceDate: '',
          maintenanceType: 'scheduled',
          serviceProvider: '',
          cost: '0',
          notes: '',
        });
        this.saved('Riwayat pemeliharaan berhasil dicatat.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Riwayat pemeliharaan gagal disimpan.'),
    });
  }

  protected createWasteEntry(): void {
    const warehouseId = this.selectedWarehouseId();
    const form = this.wasteDraft();
    if (!warehouseId || !form.itemName.trim() || !form.quantity || !form.unit.trim()) return;
    this.saving.set(true);
    this.clearMessages();
    this.api.createWaste({
      warehouseId,
      category: form.category,
      itemName: form.itemName.trim(),
      quantity: form.quantity,
      unit: form.unit.trim(),
      estimatedCost: form.estimatedCost || '0',
      occurredAt: form.occurredAt,
      notes: form.notes.trim() || null,
    }).subscribe({
      next: () => {
        this.wasteDraft.set({
          category: 'packaging',
          itemName: '',
          quantity: '',
          unit: '',
          estimatedCost: '0',
          occurredAt: today(),
          notes: '',
        });
        this.saved('Catatan limbah berhasil disimpan.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Catatan limbah gagal disimpan.'),
    });
  }

  protected userName(id: string | null): string {
    if (!id) return 'Belum ditugaskan';
    return this.users().find((user) => String(user.id) === id)?.name ?? 'Pengguna tidak ditemukan';
  }

  protected equipmentName(id: string): string {
    return this.equipment().find((item) => item.id === id)?.name ?? 'Peralatan';
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected dismissError(): void {
    this.errorMessage.set('');
  }

  protected dismissSuccess(): void {
    this.successMessage.set('');
  }

  private updateTask(task: StoreOperationsTask, input: { status: StoreOperationsTask['status'] }): void {
    this.busyId.set(task.id);
    this.api.updateTask(task.id, input).subscribe({
      next: () => {
        this.saved(input.status === 'in_progress' ? 'Tugas mulai dikerjakan.' : 'Tugas diperbarui.');
        this.loadLists();
      },
      error: (error: unknown) => this.fail(error, 'Tugas gagal diperbarui.'),
    });
  }

  private loadReferences(): void {
    this.loading.set(true);
    forkJoin({
      warehouses: this.api.getWarehouses(),
      users: this.pos.getUsers({ page: 1, limit: 100, sortBy: 'name', sortOrder: 'asc' }),
      equipment: this.equipmentApi.getEquipment({
        page: 1,
        limit: 100,
        activeOnly: true,
        sortBy: 'name',
        sortOrder: 'asc',
      }),
    }).subscribe({
      next: ({ warehouses, users, equipment }) => {
        this.warehouses.set(warehouses);
        this.users.set(users.data.filter((user) => user.active));
        this.equipment.set(equipment.data.filter((item) => item.active));
        const selected = this.selectedWarehouseId() || warehouses[0]?.id || '';
        this.selectedWarehouseId.set(selected);
        this.loading.set(false);
        if (selected) {
          this.loadLists();
          this.loadChecklist();
        }
      },
      error: (error: unknown) => this.fail(error, 'Data referensi operasional gagal dimuat.'),
    });
  }

  private loadLists(): void {
    const warehouseId = this.selectedWarehouseId();
    if (!warehouseId) return;
    this.loading.set(true);
    forkJoin({
      tasks: this.api.getTasks(warehouseId),
      incidents: this.api.getIncidents(warehouseId),
      maintenance: this.api.getMaintenance(warehouseId),
      waste: this.api.getWaste(warehouseId),
      temperatures: this.api.getTemperatureLogs(warehouseId),
      cleanliness: this.api.getCleanlinessLogs(warehouseId),
      assetHandovers: this.api.getAssetHandovers(warehouseId),
    }).subscribe({
      next: ({ tasks, incidents, maintenance, waste, temperatures, cleanliness, assetHandovers }) => {
        this.tasks.set(tasks.data);
        this.incidents.set(incidents.data);
        this.maintenance.set(maintenance.data);
        this.wasteEntries.set(waste.data);
        this.temperatureLogs.set(temperatures.data);
        this.cleanlinessLogs.set(cleanliness.data);
        this.assetHandovers.set(assetHandovers.data);
        this.loading.set(false);
        this.busyId.set('');
      },
      error: (error: unknown) => this.fail(error, 'Data operasional cabang gagal dimuat.'),
    });
  }

  private loadChecklist(): void {
    const warehouseId = this.selectedWarehouseId();
    if (!warehouseId) return;
    this.api.getChecklist({
      warehouseId,
      periodType: this.checklistPeriodType(),
      periodStart: this.checklistStart(),
    }).subscribe({
      next: ({ checklist, metrics }) => {
        this.checklist.set(checklist);
        this.checklistMetrics.set(metrics);
        this.checklistChecks.set(checklist?.checks ?? emptyChecks());
        this.checklistNotes.set(checklist?.notes ?? '');
      },
      error: (error: unknown) => this.fail(error, 'Checklist penutupan gagal dimuat.'),
    });
  }

  private saved(message: string): void {
    this.saving.set(false);
    this.busyId.set('');
    this.successMessage.set(message);
    this.loadLists();
  }

  private fail(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
    this.saving.set(false);
    this.busyId.set('');
    this.loading.set(false);
  }

  private clearMessages(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
  }
}
