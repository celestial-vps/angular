import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { finalize } from 'rxjs';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';

interface ProductionOption { id: string; name: string; sku?: string; unit?: string; stock?: number; assetTag?: string | null; category?: string; code?: string; employeeCode?: string | null; }
interface ProductionOptions { variants: ProductionOption[]; materials: ProductionOption[]; equipment: ProductionOption[]; locations: ProductionOption[]; recipes?: ProductionRecipe[]; operators?: ProductionOption[]; }
interface MaterialUse { rawMaterialId: string; quantity: number | null; substituteMaterialIds?: string[]; }
interface RecipeStep { name: string; instruction: string; durationMinutes: number | null; }
interface RecipeComponent { recipeId: string; quantity: number | null; }
interface ProductionRecipe { id: string; name: string; productId: string; outputQuantity: number; notes?: string | null; active: boolean; version: number; approvalStatus: 'pending' | 'approved' | 'rejected'; approvedBy?: string | null; yieldTolerancePercent: number; workInstructions?: string | null; instructionAttachments: string[]; steps: RecipeStep[]; components: RecipeComponent[]; product?: ProductionOption; materials: Array<{ id: string; rawMaterialId: string; quantity: number; substituteMaterialIds?: string[]; rawMaterial?: ProductionOption }>; versions?: Array<{ id: string; version: number; approvalStatus: string; reviewNote?: string | null; createdAt: string; snapshot?: { name: string; outputQuantity: number; materials?: Array<{ rawMaterialId: string; quantity: number }>; steps?: RecipeStep[] }; }>; }
interface ProductionMaterialTrace { id: string; quantity: number; unitCost: number; rawMaterial?: { name: string; unit: string }; sourceLots: Array<{ lotNumber: string; quantity: number; unitCost: number }>; }
interface ProductionRun { id: string; reference: string; recipeName?: string | null; recipeVersion?: number | null; product?: ProductionOption; quantity: number; targetQuantity?: number; yieldVariancePercent?: number; toleranceExceeded?: boolean; operator?: ProductionOption; startedAt?: string | null; completedAt?: string | null; notes?: string | null; createdAt: string; materials: ProductionMaterialTrace[]; equipment: Array<{ equipmentRecord?: { name: string; assetTag: string | null } }>; byproducts?: Array<{ productId: string; quantity: number; lotId?: string }>; waste?: Array<{ rawMaterialId: string; quantity: number; reason: string }>; actualMaterialUses?: { expected: Array<{ rawMaterialId: string; quantity: number }>; actual: Array<{ rawMaterialId: string; quantity: number }> }; qcStatus: 'pending' | 'passed' | 'rejected'; qcNote?: string | null; outputLot?: { lotNumber: string }; }
interface StageInspection { id: string; stageIndex: number; stageName: string; status: 'passed' | 'rejected'; measurements: Record<string, unknown>; note?: string | null; inspectedAt?: string; }
interface ProductionWorkOrder { id: string; reference: string; recipeId: string; recipeVersion: number; targetQuantity: number; scheduledAt: string; estimatedDurationMinutes: number; equipmentIds: string[]; status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled'; startedAt?: string | null; completedAt?: string | null; recipe?: ProductionRecipe; location?: ProductionOption; operator?: ProductionOption; productionRun?: ProductionRun; stageInspections?: StageInspection[]; }
interface ProductivitySummary { periodDays: number; totalBatches: number; targetOutput: number; actualOutput: number; averageYieldVariancePercent: number; totalMaterialCost: number; materialCostPerOutputUnit: number; wasteQuantity: number; }
interface MaterialRequirement { rawMaterialId: string; locationId: string; requiredQuantity: number; availableQuantity: number; shortageQuantity: number; workOrderCount: number; material?: ProductionOption; }
interface MaterialRequirementSummary { pendingWorkOrders: number; requirements: MaterialRequirement[]; }
interface ProductionLotTrace { lots: Array<{ id: string; lotNumber: string; onHand: number; rawMaterial?: ProductionOption; product?: ProductionOption }>; consumedInBatches: Array<{ quantity: number; rawMaterial?: ProductionOption; productionRun?: { reference: string; product?: ProductionOption; outputLot?: { lotNumber: string } } }>; producedBatches: Array<{ reference: string; product?: ProductionOption; materials: ProductionMaterialTrace[] }>; }

@Component({
  selector: 'app-production-page',
  standalone: true,
  imports: [FormsModule, DatePipe, DecimalPipe, UiAdminShell],
  templateUrl: './production-page.html',
  styleUrl: './production-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductionPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly options = signal<ProductionOptions>({ variants: [], materials: [], equipment: [], locations: [] });
  protected readonly recipes = signal<ProductionRecipe[]>([]);
  protected readonly runs = signal<ProductionRun[]>([]);
  protected readonly workOrders = signal<ProductionWorkOrder[]>([]);
  protected readonly productivity = signal<ProductivitySummary | null>(null);
  protected readonly materialRequirements = signal<MaterialRequirementSummary | null>(null);
  protected readonly lotSearch = signal('');
  protected readonly lotTrace = signal<ProductionLotTrace | null>(null);
  protected readonly traceBusy = signal(false);
  protected readonly pendingQcCount = computed(() => this.runs().filter((run) => run.qcStatus === 'pending').length);
  protected readonly recipeMaterials = signal<MaterialUse[]>([{ rawMaterialId: '', quantity: null }]);
  protected readonly recipeSteps = signal<RecipeStep[]>([]);
  protected readonly recipeComponents = signal<RecipeComponent[]>([]);
  protected readonly workInstructions = signal('');
  protected readonly recipeTolerance = signal(0);
  protected readonly attachmentUrl = signal('');
  protected readonly workOrderRecipeId = signal('');
  protected readonly workOrderLocationId = signal('');
  protected readonly workOrderOperatorId = signal('');
  protected readonly workOrderTarget = signal<number | null>(null);
  protected readonly workOrderScheduledAt = signal(this.defaultScheduleTime());
  protected readonly workOrderDuration = signal(60);
  protected readonly workOrderEquipmentIds = signal<string[]>([]);
  protected readonly workOrderBusy = signal(false);
  protected readonly completingWorkOrder = signal<ProductionWorkOrder | null>(null);
  protected readonly completionQuantity = signal<number | null>(null);
  protected readonly completionMaterials = signal<MaterialUse[]>([]);
  protected readonly byproductDrafts = signal<Array<{ productId: string; quantity: number | null }>>([]);
  protected readonly wasteDrafts = signal<Array<{ rawMaterialId: string; quantity: number | null; reason: string }>>([]);
  protected readonly printRecipe = signal<ProductionRecipe | null>(null);
  protected readonly equipmentIds = signal<string[]>([]);
  protected readonly recipeId = signal('');
  protected readonly editingRecipeId = signal('');
  protected readonly recipeName = signal('');
  protected readonly recipeProductId = signal('');
  protected readonly recipeOutputQuantity = signal<number | null>(1);
  protected readonly recipeNotes = signal('');
  protected readonly locationId = signal('');
  protected readonly quantity = signal<number | null>(null);
  protected readonly reference = signal('');
  protected readonly notes = signal('');
  protected readonly busy = signal(false);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly activeRecipes = computed(() => this.recipes().filter((recipe) => recipe.active && recipe.approvalStatus === 'approved'));
  protected readonly selectedRecipe = computed(() => this.activeRecipes().find((recipe) => recipe.id === this.recipeId()) ?? null);
  protected readonly scaledMaterials = computed(() => {
    const recipe = this.selectedRecipe();
    const output = Number(this.quantity());
    if (!recipe || !Number.isFinite(output) || output <= 0) return [];
    return this.expandRecipeForDisplay(recipe, output, new Set());
  });

  ngOnInit(): void { this.load(); }

  protected load(): void {
    this.loading.set(true);
    this.http.get<ProductionOptions>('/api/v1/production/options').subscribe({
      next: (data) => { this.options.set(data); this.recipes.set(data.recipes ?? []); this.locationId.set(this.locationId() || data.locations[0]?.id || ''); this.loading.set(false); },
      error: (error) => { this.error.set(error?.error?.message ?? 'Gagal memuat data produksi.'); this.loading.set(false); },
    });
    this.http.get<ProductionRun[]>('/api/v1/production').subscribe({ next: (data) => this.runs.set(data), error: () => undefined });
    this.http.get<ProductionRecipe[]>('/api/v1/production/recipes').subscribe({ next: (data) => this.recipes.set(data), error: () => undefined });
    this.http.get<ProductionWorkOrder[]>('/api/v1/production/work-orders').subscribe({ next: (data) => this.workOrders.set(data), error: () => undefined });
    this.http.get<ProductivitySummary>('/api/v1/production/productivity-summary').subscribe({ next: (data) => this.productivity.set(data), error: () => undefined });
    this.http.get<MaterialRequirementSummary>('/api/v1/production/material-requirements').subscribe({ next: (data) => this.materialRequirements.set(data), error: () => undefined });
  }

  protected addRecipeMaterial(): void { this.recipeMaterials.update((rows) => [...rows, { rawMaterialId: '', quantity: null }]); }
  protected removeRecipeMaterial(index: number): void { this.recipeMaterials.update((rows) => rows.filter((_, rowIndex) => rowIndex !== index)); }
  protected updateRecipeMaterial(index: number, key: keyof MaterialUse, value: string | number | string[] | null): void {
    this.recipeMaterials.update((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row));
  }
  protected addRecipeStep(): void { this.recipeSteps.update((steps) => [...steps, { name: '', instruction: '', durationMinutes: null }]); }
  protected updateRecipeStep(index: number, key: keyof RecipeStep, value: string | number | null): void { this.recipeSteps.update((steps) => steps.map((step, i) => i === index ? { ...step, [key]: value } : step)); }
  protected removeRecipeStep(index: number): void { this.recipeSteps.update((steps) => steps.filter((_step, i) => i !== index)); }
  protected addRecipeComponent(): void { this.recipeComponents.update((rows) => [...rows, { recipeId: '', quantity: null }]); }
  protected updateRecipeComponent(index: number, key: keyof RecipeComponent, value: string | number | null): void { this.recipeComponents.update((rows) => rows.map((row, i) => i === index ? { ...row, [key]: value } : row)); }
  protected removeRecipeComponent(index: number): void { this.recipeComponents.update((rows) => rows.filter((_row, i) => i !== index)); }
  protected selectRecipe(id: string): void {
    this.recipeId.set(id);
    const recipe = this.activeRecipes().find((row) => row.id === id);
    if (recipe) this.notes.set(recipe.notes ?? '');
  }
  protected editRecipe(recipe: ProductionRecipe): void {
    this.editingRecipeId.set(recipe.id); this.recipeName.set(recipe.name); this.recipeProductId.set(recipe.productId);
    this.recipeOutputQuantity.set(Number(recipe.outputQuantity)); this.recipeNotes.set(recipe.notes ?? '');
    this.recipeMaterials.set(recipe.materials.map((line) => ({ rawMaterialId: line.rawMaterialId, quantity: Number(line.quantity), substituteMaterialIds: line.substituteMaterialIds ?? [] })));
    this.recipeSteps.set(recipe.steps ?? []); this.recipeComponents.set(recipe.components ?? []);
    this.workInstructions.set(recipe.workInstructions ?? ''); this.recipeTolerance.set(Number(recipe.yieldTolerancePercent ?? 0));
    document.getElementById('recipe-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  protected clearRecipeDraft(): void {
    this.editingRecipeId.set(''); this.recipeName.set(''); this.recipeProductId.set(''); this.recipeOutputQuantity.set(1);
    this.recipeNotes.set(''); this.recipeMaterials.set([{ rawMaterialId: '', quantity: null, substituteMaterialIds: [] }]);
    this.recipeSteps.set([]); this.recipeComponents.set([]); this.workInstructions.set(''); this.recipeTolerance.set(0);
  }
  protected saveRecipe(): void {
    const materials = this.recipeMaterials().filter((line) => line.rawMaterialId && Number(line.quantity) > 0);
    if (!this.recipeName().trim() || !this.recipeProductId() || !Number(this.recipeOutputQuantity()) || !materials.length) {
      this.error.set('Lengkapi nama resep, produk hasil, hasil per takaran, dan minimal satu bahan baku.'); return;
    }
    if (new Set(materials.map((line) => line.rawMaterialId)).size !== materials.length) {
      this.error.set('Bahan baku yang sama tidak boleh dimasukkan dua kali dalam satu resep.'); return;
    }
    this.error.set(''); this.success.set(''); this.busy.set(true);
    const payload = {
      name: this.recipeName().trim(), productId: this.recipeProductId(), outputQuantity: this.recipeOutputQuantity(), notes: this.recipeNotes(), materials,
      yieldTolerancePercent: this.recipeTolerance(), workInstructions: this.workInstructions(), steps: this.recipeSteps().filter((step) => step.name.trim() && step.instruction.trim()),
      components: this.recipeComponents().filter((component) => component.recipeId && Number(component.quantity) > 0),
      instructionAttachments: [...(this.editingRecipeId() ? this.recipes().find((recipe) => recipe.id === this.editingRecipeId())?.instructionAttachments ?? [] : []), ...(this.attachmentUrl().trim() ? [this.attachmentUrl().trim()] : [])]
    };
    const request = this.editingRecipeId()
      ? this.http.put<ProductionRecipe>(`/api/v1/production/recipes/${this.editingRecipeId()}`, payload)
      : this.http.post<ProductionRecipe>('/api/v1/production/recipes', payload);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.success.set('Versi resep tersimpan dan menunggu persetujuan admin lain sebelum dapat dipakai.'); this.clearRecipeDraft(); this.attachmentUrl.set(''); this.load(); },
      error: (error) => this.error.set(error?.error?.message ?? 'Resep gagal disimpan.'),
    });
  }
  protected reviewRecipe(recipe: ProductionRecipe, status: 'approved' | 'rejected'): void {
    const note = status === 'rejected' ? window.prompt(`Alasan penolakan resep ${recipe.name} v${recipe.version}:`) : window.prompt(`Catatan persetujuan resep ${recipe.name} v${recipe.version} (opsional):`) ?? '';
    if (note === null || (status === 'rejected' && !note.trim())) return;
    this.http.patch<ProductionRecipe>(`/api/v1/production/recipes/${recipe.id}/approval`, { status, note }).subscribe({
      next: () => { this.success.set(status === 'approved' ? `Resep ${recipe.name} v${recipe.version} disetujui.` : `Resep ${recipe.name} v${recipe.version} ditolak.`); this.load(); },
      error: (error) => this.error.set(error?.error?.message ?? 'Persetujuan resep gagal disimpan.'),
    });
  }
  protected uploadAttachment(recipe: ProductionRecipe, event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const form = new FormData(); form.append('image', file);
    this.http.post<ProductionRecipe>(`/api/v1/production/recipes/${recipe.id}/attachments`, form).subscribe({
      next: () => { this.success.set('Lampiran tersimpan sebagai versi resep baru yang menunggu persetujuan.'); this.load(); },
      error: (error) => this.error.set(error?.error?.message ?? 'Lampiran gagal diunggah.'),
    });
    (event.target as HTMLInputElement).value = '';
  }
  protected toggleRecipe(recipe: ProductionRecipe): void {
    this.http.patch<ProductionRecipe>(`/api/v1/production/recipes/${recipe.id}/active`, { active: !recipe.active }).subscribe({
      next: () => { this.success.set(recipe.active ? 'Resep dinonaktifkan.' : 'Resep diaktifkan.'); if (this.recipeId() === recipe.id && recipe.active) this.recipeId.set(''); this.load(); },
      error: (error) => this.error.set(error?.error?.message ?? 'Status resep gagal diubah.'),
    });
  }
  protected toggleEquipment(id: string, checked: boolean): void {
    this.equipmentIds.update((ids) => checked ? [...new Set([...ids, id])] : ids.filter((item) => item !== id));
  }
  protected createWorkOrder(): void {
    if (!this.workOrderRecipeId() || !this.workOrderLocationId() || !Number(this.workOrderTarget()) || !this.workOrderScheduledAt()) {
      this.error.set('Pilih resep, lokasi, target hasil, dan jadwal perintah kerja.'); return;
    }
    this.workOrderBusy.set(true);
    this.http.post<ProductionWorkOrder>('/api/v1/production/work-orders', {
      recipeId: this.workOrderRecipeId(), locationId: this.workOrderLocationId(), targetQuantity: this.workOrderTarget(),
      scheduledAt: new Date(this.workOrderScheduledAt()).toISOString(), operatorId: this.workOrderOperatorId() || null,
      estimatedDurationMinutes: this.workOrderDuration(),
      equipmentIds: this.workOrderEquipmentIds(),
    }).pipe(finalize(() => this.workOrderBusy.set(false))).subscribe({
      next: () => { this.success.set('Perintah kerja terjadwal. Stok belum berubah sampai batch diselesaikan.'); this.workOrderTarget.set(null); this.load(); },
      error: (error) => this.error.set(error?.error?.message ?? 'Perintah kerja gagal dibuat.'),
    });
  }
  protected toggleWorkOrderEquipment(id: string, checked: boolean): void {
    this.workOrderEquipmentIds.update((ids) => checked ? [...new Set([...ids, id])] : ids.filter((item) => item !== id));
  }
  protected startWorkOrder(order: ProductionWorkOrder): void {
    this.http.patch<ProductionWorkOrder>(`/api/v1/production/work-orders/${order.id}/start`, {}).subscribe({ next: () => this.load(), error: (error) => this.error.set(error?.error?.message ?? 'Perintah kerja gagal dimulai.') });
  }
  protected cancelWorkOrder(order: ProductionWorkOrder): void {
    if (!window.confirm(`Batalkan perintah kerja ${order.reference}?`)) return;
    this.http.patch<ProductionWorkOrder>(`/api/v1/production/work-orders/${order.id}/cancel`, {}).subscribe({ next: () => { this.success.set('Perintah kerja dibatalkan.'); this.load(); }, error: (error) => this.error.set(error?.error?.message ?? 'Perintah kerja gagal dibatalkan.') });
  }
  protected stageInspection(order: ProductionWorkOrder, stageIndex: number): StageInspection | undefined { return order.stageInspections?.find((inspection) => inspection.stageIndex === stageIndex); }
  protected recordStageInspection(order: ProductionWorkOrder, stageIndex: number, status: 'passed' | 'rejected'): void {
    const stage = order.recipe?.steps[stageIndex]; if (!stage) return;
    const measurement = window.prompt(`Hasil pengukuran / pemeriksaan tahap “${stage.name}” (opsional):`, '') ?? '';
    const note = status === 'rejected' ? window.prompt(`Catatan penolakan tahap “${stage.name}”:`, '') : window.prompt(`Catatan tahap “${stage.name}” (opsional):`, '') ?? '';
    if (note === null || (status === 'rejected' && !note.trim())) return;
    this.http.post<ProductionWorkOrder>(`/api/v1/production/work-orders/${order.id}/stage-qc`, { stageIndex, status, measurements: measurement.trim() ? { hasil: measurement.trim() } : {}, note }).subscribe({
      next: () => { this.success.set(`QC tahap ${stage.name} ${status === 'passed' ? 'lulus' : 'ditolak'}.`); this.load(); },
      error: (error) => this.error.set(error?.error?.message ?? 'QC tahap gagal disimpan.'),
    });
  }
  protected traceProductionLot(): void {
    const lotNumber = this.lotSearch().trim(); if (!lotNumber) return;
    this.traceBusy.set(true); this.lotTrace.set(null);
    this.http.get<ProductionLotTrace>(`/api/v1/production/lots/${encodeURIComponent(lotNumber)}/traceability`).pipe(finalize(() => this.traceBusy.set(false))).subscribe({
      next: (trace) => this.lotTrace.set(trace),
      error: (error) => { this.lotTrace.set(null); this.error.set(error?.error?.message ?? 'Lot tidak dapat ditelusuri.'); },
    });
  }
  protected prepareCompletion(order: ProductionWorkOrder): void {
    this.completingWorkOrder.set(order); this.completionQuantity.set(Number(order.targetQuantity));
    this.completionMaterials.set(this.expandRecipeForDisplay(order.recipe!, Number(order.targetQuantity), new Set()).map((line) => ({ rawMaterialId: line.rawMaterialId, quantity: line.scaledQuantity })));
    this.byproductDrafts.set([]); this.wasteDrafts.set([]);
  }
  protected addCompletionMaterial(): void { this.completionMaterials.update((rows) => [...rows, { rawMaterialId: '', quantity: null }]); }
  protected updateCompletionMaterial(index: number, key: keyof MaterialUse, value: string | number | null): void { this.completionMaterials.update((rows) => rows.map((row, i) => i === index ? { ...row, [key]: value } : row)); }
  protected removeCompletionMaterial(index: number): void { this.completionMaterials.update((rows) => rows.filter((_row, i) => i !== index)); }
  protected addByproduct(): void { this.byproductDrafts.update((rows) => [...rows, { productId: '', quantity: null }]); }
  protected updateByproduct(index: number, key: 'productId' | 'quantity', value: string | number | null): void { this.byproductDrafts.update((rows) => rows.map((row, i) => i === index ? { ...row, [key]: value } : row)); }
  protected removeByproduct(index: number): void { this.byproductDrafts.update((rows) => rows.filter((_row, i) => i !== index)); }
  protected addWaste(): void { this.wasteDrafts.update((rows) => [...rows, { rawMaterialId: '', quantity: null, reason: '' }]); }
  protected updateWaste(index: number, key: 'rawMaterialId' | 'quantity' | 'reason', value: string | number | null): void { this.wasteDrafts.update((rows) => rows.map((row, i) => i === index ? { ...row, [key]: value } : row)); }
  protected removeWaste(index: number): void { this.wasteDrafts.update((rows) => rows.filter((_row, i) => i !== index)); }
  protected completeWorkOrder(): void {
    const order = this.completingWorkOrder(); if (!order || !Number(this.completionQuantity())) return;
    this.workOrderBusy.set(true);
    const actualMaterials = this.completionMaterials().filter((line) => line.rawMaterialId && Number(line.quantity) > 0);
    const byproducts = this.byproductDrafts().filter((line) => line.productId && Number(line.quantity) > 0);
    const waste = this.wasteDrafts().filter((line) => line.rawMaterialId && Number(line.quantity) > 0 && line.reason.trim());
    this.http.patch<ProductionWorkOrder>(`/api/v1/production/work-orders/${order.id}/complete`, {
      actualQuantity: this.completionQuantity(), actualMaterials, byproducts, waste,
    }).pipe(finalize(() => this.workOrderBusy.set(false))).subscribe({
      next: () => { this.success.set(`Batch ${order.reference} selesai. Bahan, hasil aktual, produk sampingan, dan limbah dicatat.`); this.completingWorkOrder.set(null); this.load(); },
      error: (error) => this.error.set(error?.error?.message ?? 'Penyelesaian batch gagal.'),
    });
  }
  protected printRecipeSheet(recipe: ProductionRecipe): void { this.printRecipe.set(recipe); setTimeout(() => window.print(), 0); }
  protected defaultScheduleTime(): string { const date = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); return date.toISOString().slice(0, 16); }
  private expandRecipeForDisplay(recipe: ProductionRecipe, output: number, path: Set<string>): Array<{ id: string; rawMaterialId: string; rawMaterial?: ProductionOption; scaledQuantity: number }> {
    if (path.has(recipe.id)) return [];
    const nextPath = new Set(path); nextPath.add(recipe.id);
    const factor = output / Number(recipe.outputQuantity);
    const quantities = new Map<string, number>();
    const add = (materialId: string, quantity: number) => quantities.set(materialId, (quantities.get(materialId) ?? 0) + quantity);
    for (const line of recipe.materials ?? []) add(line.rawMaterialId, Number(line.quantity) * factor);
    for (const component of recipe.components ?? []) {
      const nested = this.recipes().find((item) => item.id === component.recipeId && item.approvalStatus === 'approved' && item.active);
      if (nested) for (const line of this.expandRecipeForDisplay(nested, Number(component.quantity) * factor, nextPath)) add(line.rawMaterialId, line.scaledQuantity);
    }
    return [...quantities.entries()].map(([rawMaterialId, quantity]) => ({ id: rawMaterialId, rawMaterialId, rawMaterial: this.options().materials.find((material) => material.id === rawMaterialId), scaledQuantity: Math.round(quantity * 1000) / 1000 }));
  }
  protected submit(): void {
    this.error.set(''); this.success.set('');
    if (!this.locationId() || !this.recipeId() || !Number(this.quantity())) {
      this.error.set('Pilih lokasi, resep produksi, dan jumlah hasil.'); return;
    }
    this.busy.set(true);
    this.http.post<ProductionRun>('/api/v1/production', {
      locationId: this.locationId(), recipeId: this.recipeId(), quantity: this.quantity(), reference: this.reference() || undefined,
      notes: this.notes() || undefined, equipmentIds: this.equipmentIds(),
    }).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (data) => {
        this.success.set(`Produksi ${data.reference} dicatat. Hasil batch menunggu pemeriksaan QC di karantina.`);
        this.reference.set(''); this.quantity.set(null); this.notes.set(''); this.recipeId.set(''); this.equipmentIds.set([]);
        this.load();
      },
      error: (error) => this.error.set(error?.error?.message ?? 'Produksi gagal dicatat. Periksa stok bahan baku dan lokasi.'),
    });
  }

  protected decideQuality(run: ProductionRun, status: 'passed' | 'rejected'): void {
    const note = status === 'rejected'
      ? window.prompt(`Catatan penolakan QC untuk ${run.reference}:`)
      : window.prompt(`Catatan QC lulus untuk ${run.reference} (opsional):`) ?? '';
    if (note === null) return;
    if (status === 'rejected' && !note.trim()) { this.error.set('Catatan wajib diisi untuk batch yang ditolak QC.'); return; }
    this.error.set(''); this.success.set(''); this.busy.set(true);
    this.http.patch<ProductionRun>(`/api/v1/production/${run.id}/qc`, { status, note })
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => { this.success.set(status === 'passed' ? `QC ${run.reference} lulus. Produk sudah dipindahkan ke lokasi stok produksi.` : `QC ${run.reference} ditolak. Stok tetap tertahan di karantina.`); this.load(); },
        error: (error) => this.error.set(error?.error?.message ?? 'Keputusan QC gagal disimpan.'),
      });
  }
}
