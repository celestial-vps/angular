import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';

interface ProductionOption { id: string; name: string; sku?: string; unit?: string; stock?: number; }
interface RecipeStep { name: string; instruction: string; durationMinutes: number | null; }
interface RecipeComponent { recipeId: string; quantity: number | null; }
interface MaterialUse { rawMaterialId: string; quantity: number | null; substituteMaterialIds?: string[]; }
interface ProductionRecipe {
  id: string; name: string; productId: string; outputQuantity: number; notes?: string | null; active: boolean; version: number;
  approvalStatus: 'pending' | 'approved' | 'rejected'; approvedBy?: string | null; yieldTolerancePercent: number;
  workInstructions?: string | null; instructionAttachments: string[]; steps: RecipeStep[]; components: RecipeComponent[];
  product?: ProductionOption; materials: Array<{ id: string; rawMaterialId: string; quantity: number; substituteMaterialIds?: string[]; rawMaterial?: ProductionOption }>;
  versions?: Array<{ id: string; version: number; approvalStatus: string; reviewNote?: string | null; createdAt: string; snapshot?: { name: string; outputQuantity: number; materials?: Array<{ rawMaterialId: string; quantity: number }>; steps?: RecipeStep[] }; }>;
}
interface ProductionOptions { variants: ProductionOption[]; materials: ProductionOption[]; recipes?: ProductionRecipe[]; }

@Component({
  selector: 'app-production-recipes-page', standalone: true,
  imports: [FormsModule, DatePipe, UiAdminShell],
  templateUrl: './production-recipes-page.html', styleUrl: './production-recipes-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductionRecipesPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly options = signal<ProductionOptions>({ variants: [], materials: [] });
  protected readonly recipes = signal<ProductionRecipe[]>([]);
  protected readonly recipeMaterials = signal<MaterialUse[]>([{ rawMaterialId: '', quantity: null }]);
  protected readonly recipeSteps = signal<RecipeStep[]>([]);
  protected readonly recipeComponents = signal<RecipeComponent[]>([]);
  protected readonly workInstructions = signal('');
  protected readonly recipeTolerance = signal(0);
  protected readonly attachmentUrl = signal('');
  protected readonly printRecipe = signal<ProductionRecipe | null>(null);
  protected readonly editingRecipeId = signal('');
  protected readonly recipeName = signal('');
  protected readonly recipeProductId = signal('');
  protected readonly recipeOutputQuantity = signal<number | null>(1);
  protected readonly recipeNotes = signal('');
  protected readonly busy = signal(false);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly activeRecipes = computed(() => this.recipes().filter((recipe) => recipe.active && recipe.approvalStatus === 'approved'));

  ngOnInit(): void { this.load(); }
  protected load(): void {
    this.loading.set(true);
    this.http.get<ProductionOptions>('/api/v1/production/options').subscribe({ next: (data) => { this.options.set(data); this.loading.set(false); }, error: (error) => { this.error.set(error?.error?.message ?? 'Gagal memuat data resep.'); this.loading.set(false); } });
    this.http.get<ProductionRecipe[]>('/api/v1/production/recipes').subscribe({ next: (data) => this.recipes.set(data), error: (error) => this.error.set(error?.error?.message ?? 'Gagal memuat daftar resep.') });
  }
  protected addRecipeMaterial(): void { this.recipeMaterials.update((rows) => [...rows, { rawMaterialId: '', quantity: null, substituteMaterialIds: [] }]); }
  protected removeRecipeMaterial(index: number): void { this.recipeMaterials.update((rows) => rows.filter((_row, i) => i !== index)); }
  protected updateRecipeMaterial(index: number, key: keyof MaterialUse, value: string | number | string[] | null): void { this.recipeMaterials.update((rows) => rows.map((row, i) => i === index ? { ...row, [key]: value } : row)); }
  protected addRecipeStep(): void { this.recipeSteps.update((rows) => [...rows, { name: '', instruction: '', durationMinutes: null }]); }
  protected updateRecipeStep(index: number, key: keyof RecipeStep, value: string | number | null): void { this.recipeSteps.update((rows) => rows.map((row, i) => i === index ? { ...row, [key]: value } : row)); }
  protected removeRecipeStep(index: number): void { this.recipeSteps.update((rows) => rows.filter((_row, i) => i !== index)); }
  protected addRecipeComponent(): void { this.recipeComponents.update((rows) => [...rows, { recipeId: '', quantity: null }]); }
  protected updateRecipeComponent(index: number, key: keyof RecipeComponent, value: string | number | null): void { this.recipeComponents.update((rows) => rows.map((row, i) => i === index ? { ...row, [key]: value } : row)); }
  protected removeRecipeComponent(index: number): void { this.recipeComponents.update((rows) => rows.filter((_row, i) => i !== index)); }
  protected editRecipe(recipe: ProductionRecipe): void {
    this.editingRecipeId.set(recipe.id); this.recipeName.set(recipe.name); this.recipeProductId.set(recipe.productId);
    this.recipeOutputQuantity.set(Number(recipe.outputQuantity)); this.recipeNotes.set(recipe.notes ?? '');
    this.recipeMaterials.set(recipe.materials.map((line) => ({ rawMaterialId: line.rawMaterialId, quantity: Number(line.quantity), substituteMaterialIds: line.substituteMaterialIds ?? [] })));
    this.recipeSteps.set(recipe.steps ?? []); this.recipeComponents.set(recipe.components ?? []);
    this.workInstructions.set(recipe.workInstructions ?? ''); this.recipeTolerance.set(Number(recipe.yieldTolerancePercent ?? 0));
    document.getElementById('recipe-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  protected clearRecipeDraft(): void {
    this.editingRecipeId.set(''); this.recipeName.set(''); this.recipeProductId.set(''); this.recipeOutputQuantity.set(1); this.recipeNotes.set('');
    this.recipeMaterials.set([{ rawMaterialId: '', quantity: null, substituteMaterialIds: [] }]); this.recipeSteps.set([]); this.recipeComponents.set([]);
    this.workInstructions.set(''); this.recipeTolerance.set(0);
  }
  protected saveRecipe(): void {
    const materials = this.recipeMaterials().filter((line) => line.rawMaterialId && Number(line.quantity) > 0);
    if (!this.recipeName().trim() || !this.recipeProductId() || !Number(this.recipeOutputQuantity()) || !materials.length) { this.error.set('Lengkapi nama resep, produk hasil, hasil per takaran, dan minimal satu bahan baku.'); return; }
    if (new Set(materials.map((line) => line.rawMaterialId)).size !== materials.length) { this.error.set('Bahan baku yang sama tidak boleh dimasukkan dua kali dalam satu resep.'); return; }
    this.error.set(''); this.success.set(''); this.busy.set(true);
    const payload = {
      name: this.recipeName().trim(), productId: this.recipeProductId(), outputQuantity: this.recipeOutputQuantity(), notes: this.recipeNotes(), materials,
      yieldTolerancePercent: this.recipeTolerance(), workInstructions: this.workInstructions(), steps: this.recipeSteps().filter((step) => step.name.trim() && step.instruction.trim()),
      components: this.recipeComponents().filter((component) => component.recipeId && Number(component.quantity) > 0),
      instructionAttachments: [...(this.editingRecipeId() ? this.recipes().find((recipe) => recipe.id === this.editingRecipeId())?.instructionAttachments ?? [] : []), ...(this.attachmentUrl().trim() ? [this.attachmentUrl().trim()] : [])]
    };
    const request = this.editingRecipeId() ? this.http.put<ProductionRecipe>(`/api/v1/production/recipes/${this.editingRecipeId()}`, payload) : this.http.post<ProductionRecipe>('/api/v1/production/recipes', payload);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.success.set('Versi resep tersimpan dan menunggu persetujuan admin lain sebelum dapat dipakai.'); this.clearRecipeDraft(); this.attachmentUrl.set(''); this.load(); }, error: (error) => this.error.set(error?.error?.message ?? 'Resep gagal disimpan.') });
  }
  protected reviewRecipe(recipe: ProductionRecipe, status: 'approved' | 'rejected'): void {
    const note = status === 'rejected' ? window.prompt(`Alasan penolakan resep ${recipe.name} v${recipe.version}:`) : window.prompt(`Catatan persetujuan resep ${recipe.name} v${recipe.version} (opsional):`) ?? '';
    if (note === null || (status === 'rejected' && !note.trim())) return;
    this.http.patch<ProductionRecipe>(`/api/v1/production/recipes/${recipe.id}/approval`, { status, note }).subscribe({ next: () => { this.success.set(status === 'approved' ? `Resep ${recipe.name} v${recipe.version} disetujui.` : `Resep ${recipe.name} v${recipe.version} ditolak.`); this.load(); }, error: (error) => this.error.set(error?.error?.message ?? 'Persetujuan resep gagal disimpan.') });
  }
  protected uploadAttachment(recipe: ProductionRecipe, event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0]; if (!file) return;
    const form = new FormData(); form.append('image', file);
    this.http.post<ProductionRecipe>(`/api/v1/production/recipes/${recipe.id}/attachments`, form).subscribe({ next: () => { this.success.set('Lampiran tersimpan sebagai versi resep baru yang menunggu persetujuan.'); this.load(); }, error: (error) => this.error.set(error?.error?.message ?? 'Lampiran gagal diunggah.') });
    (event.target as HTMLInputElement).value = '';
  }
  protected toggleRecipe(recipe: ProductionRecipe): void {
    this.http.patch<ProductionRecipe>(`/api/v1/production/recipes/${recipe.id}/active`, { active: !recipe.active }).subscribe({ next: () => { this.success.set(recipe.active ? 'Resep dinonaktifkan.' : 'Resep diaktifkan.'); this.load(); }, error: (error) => this.error.set(error?.error?.message ?? 'Status resep gagal diubah.') });
  }
  protected printRecipeSheet(recipe: ProductionRecipe): void { this.printRecipe.set(recipe); setTimeout(() => window.print(), 0); }
}
