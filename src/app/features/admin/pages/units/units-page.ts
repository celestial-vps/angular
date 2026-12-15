import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { UnitApiService } from '../../../../core/data-access/unit-api.service';
import { UnitConversion, UnitOfMeasure } from '../../../../shared/models/unit.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, FormsModule, UiAdminShell],
  selector: 'app-units-page',
  templateUrl: './units-page.html',
})
export class UnitsPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = inject(UnitApiService);
  protected readonly units = signal<UnitOfMeasure[]>([]);
  protected readonly conversions = signal<UnitConversion[]>([]);
  protected readonly unitDraft = signal({ code: '', name: '', dimension: '' });
  protected readonly conversionDraft = signal({ fromUnitId: '', toUnitId: '', factor: 1 });
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly saving = signal(false);

  ngOnInit(): void { this.load(); }
  protected dimensions(): string[] { return [...new Set(this.units().map((unit) => unit.dimension))]; }
  protected unitsForDimension(dimension: string): UnitOfMeasure[] { return this.units().filter((unit) => unit.dimension === dimension); }
  protected activeUnitCount(): number { return this.units().filter((unit) => unit.active).length; }
  protected unitCode(id: string): string { return this.units().find((unit) => unit.id === id)?.code ?? 'unit'; }
  protected updateUnit(key: 'code' | 'name' | 'dimension', value: string): void { this.unitDraft.update((draft) => ({ ...draft, [key]: value })); }
  protected updateConversion(key: 'fromUnitId' | 'toUnitId' | 'factor', value: string | number): void {
    this.conversionDraft.update((draft) => ({ ...draft, [key]: value, ...(key === 'fromUnitId' ? { toUnitId: '' } : {}) }));
  }
  protected activeUnits(): UnitOfMeasure[] { return this.units().filter((unit) => unit.active); }
  protected compatibleUnits(): UnitOfMeasure[] {
    const from = this.units().find((unit) => unit.id === this.conversionDraft().fromUnitId);
    return this.activeUnits().filter((unit) => unit.id !== from?.id && (!from || unit.dimension === from.dimension));
  }
  protected load(): void {
    this.api.list().subscribe({ next: (units) => this.units.set(units), error: (error: unknown) => this.fail(error, 'Master satuan gagal dimuat.') });
    this.api.listConversions().subscribe({ next: (rows) => this.conversions.set(rows), error: (error: unknown) => this.fail(error, 'Konversi satuan gagal dimuat.') });
  }
  protected saveUnit(): void {
    const draft = this.unitDraft();
    if (!draft.code.trim() || !draft.name.trim() || !draft.dimension.trim()) return;
    this.saving.set(true);
    this.api.create({ ...draft, code: draft.code.trim(), name: draft.name.trim(), dimension: draft.dimension.trim() }).subscribe({
      next: () => { this.unitDraft.set({ code: '', name: '', dimension: '' }); this.successMessage.set('Satuan berhasil ditambahkan.'); this.saving.set(false); this.load(); },
      error: (error: unknown) => this.fail(error, 'Satuan gagal disimpan.'),
    });
  }
  protected deactivate(unit: UnitOfMeasure): void {
    if (!window.confirm(`Nonaktifkan satuan ${unit.name}?`)) return;
    this.api.deactivate(unit.id).subscribe({ next: () => { this.successMessage.set('Satuan dinonaktifkan.'); this.load(); }, error: (error: unknown) => this.fail(error, 'Satuan gagal dinonaktifkan.') });
  }
  protected saveConversion(): void {
    const draft = this.conversionDraft();
    if (!draft.fromUnitId || !draft.toUnitId || !Number.isFinite(draft.factor) || draft.factor <= 0) return;
    this.saving.set(true);
    this.api.createConversion(draft).subscribe({
      next: () => { this.conversionDraft.set({ ...draft, toUnitId: '', factor: 1 }); this.successMessage.set('Konversi berhasil ditambahkan.'); this.saving.set(false); this.load(); },
      error: (error: unknown) => this.fail(error, 'Konversi gagal disimpan.'),
    });
  }
  protected removeConversion(row: UnitConversion): void {
    if (!window.confirm(`Hapus konversi ${row.fromUnit.code} ke ${row.toUnit.code}?`)) return;
    this.api.deleteConversion(row.id).subscribe({ next: () => { this.successMessage.set('Konversi dihapus.'); this.load(); }, error: (error: unknown) => this.fail(error, 'Konversi gagal dihapus.') });
  }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
  protected logout(): void {
    this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']), error: () => void this.router.navigate(['/login']) });
  }
  private fail(error: unknown, fallback: string): void { this.errorMessage.set(apiErrorMessage(error, fallback)); this.saving.set(false); }
}
