import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { SavedView, SavedViewConfiguration, SavedViewsApiService } from '../../../core/data-access/saved-views-api.service';
import { apiErrorMessage } from '../../utils/api-error-message';

/**
 * Lets a user save the current filters of a list page under a name and re-apply them later.
 * The host page owns the filter state: it passes the current state in `configuration`
 * and must validate whatever comes back through `applyView`, since stored data can be stale.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  selector: 'app-saved-views-bar',
  template: `
    <div class="sv-bar" role="group" aria-label="Tampilan tersimpan">
      <label class="sv-field">
        <span>Tampilan tersimpan</span>
        <select [ngModel]="selectedId()" (ngModelChange)="select($event)" [disabled]="busy()">
          <option value="">Pilih tampilan</option>
          @for (view of views(); track view.id) { <option [value]="view.id">{{ view.isDefault ? '★ ' : '' }}{{ view.name }}</option> }
        </select>
      </label>
      @if (selected(); as view) {
        <button type="button" [disabled]="busy()" (click)="toggleDefault(view)">{{ view.isDefault ? 'Lepas default' : 'Jadikan default' }}</button>
        <button type="button" [disabled]="busy()" (click)="remove(view)">Hapus</button>
      }
      @if (naming()) {
        <label class="sv-field">
          <span>Nama tampilan</span>
          <input #nameInput [ngModel]="name()" (ngModelChange)="name.set($event)" (keydown.enter)="saveNew()" (keydown.escape)="cancelNaming()" maxlength="120" />
        </label>
        <button type="button" [disabled]="busy() || !name().trim()" (click)="saveNew()">Simpan</button>
        <button type="button" (click)="cancelNaming()">Batal</button>
      } @else {
        <button type="button" [disabled]="busy()" (click)="startNaming()">Simpan filter saat ini</button>
      }
      @if (message()) { <span class="sv-message" [class.error]="isError()" role="status">{{ message() }}</span> }
    </div>
  `,
  styles: `
    :host { display: block; }
    .sv-bar { display: flex; flex-wrap: wrap; gap: .6rem; align-items: end; padding: .6rem .8rem; border: 1px dashed #cdd5e3; border-radius: 10px; background: #fbfcfe; }
    .sv-field { display: grid; gap: .25rem; font-size: 12px; font-weight: 600; color: #536079; }
    select, input { min-height: 36px; min-width: 12rem; padding: 6px 10px; border: 1px solid #d7deea; border-radius: 8px; background: #fff; font: inherit; color: #182235; }
    button { min-height: 36px; padding: 6px 12px; border: 1px solid #d7deea; border-radius: 8px; background: #fff; color: #315efb; font: inherit; font-weight: 600; cursor: pointer; }
    button:disabled { opacity: .5; cursor: default; }
    .sv-message { align-self: center; font-size: 12px; color: #1a7541; }
    .sv-message.error { color: #ae3426; }
  `,
})
export class SavedViewsBar implements OnInit {
  private readonly api = inject(SavedViewsApiService);
  private readonly destroyRef = inject(DestroyRef);

  /** Stable key for the page, for example "admin.audit-logs". */
  readonly resource = input.required<string>();
  /** Current filter state of the host page. Must be JSON-serialisable. */
  readonly configuration = input.required<SavedViewConfiguration>();
  /** Emitted when the user picks a view, and once on load when a default view exists. */
  readonly applyView = output<SavedViewConfiguration>();

  protected readonly views = signal<SavedView[]>([]);
  protected readonly selectedId = signal('');
  protected readonly naming = signal(false);
  protected readonly name = signal('');
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly isError = signal(false);

  protected selected(): SavedView | null { return this.views().find((view) => view.id === this.selectedId()) ?? null; }

  ngOnInit(): void {
    this.busy.set(true);
    this.api.list(this.resource()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (views) => {
        this.busy.set(false); this.views.set(views);
        const preferred = views.find((view) => view.isDefault);
        if (preferred) { this.selectedId.set(preferred.id); this.applyView.emit(preferred.configuration); }
      },
      error: (error: unknown) => this.fail(error, 'Tampilan tersimpan tidak dapat dimuat.'),
    });
  }

  protected select(id: string): void {
    this.selectedId.set(id);
    this.message.set('');
    const view = this.views().find((item) => item.id === id);
    if (view) this.applyView.emit(view.configuration);
  }
  protected startNaming(): void { this.message.set(''); this.name.set(this.selected()?.name ?? ''); this.naming.set(true); }
  protected cancelNaming(): void { this.naming.set(false); this.name.set(''); }

  protected saveNew(): void {
    const name = this.name().trim();
    if (!name) return;
    const existing = this.views().find((view) => view.name.toLowerCase() === name.toLowerCase());
    if (existing && !confirm(`Tampilan "${existing.name}" sudah ada. Timpa dengan filter saat ini?`)) return;
    this.persist({ name: existing?.name ?? name, isDefault: existing?.isDefault ?? false }, 'Tampilan tersimpan.');
  }
  protected toggleDefault(view: SavedView): void {
    // Re-saving keeps the stored filters, so the user's current unsaved edits do not leak into the view.
    this.persist({ name: view.name, isDefault: !view.isDefault, configuration: view.configuration },
      view.isDefault ? 'Default dilepas.' : 'Dijadikan tampilan default.');
  }
  protected remove(view: SavedView): void {
    if (!confirm(`Hapus tampilan "${view.name}"?`)) return;
    this.busy.set(true); this.message.set('');
    this.api.remove(view.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.busy.set(false); this.views.update((list) => list.filter((item) => item.id !== view.id)); this.selectedId.set(''); this.flash('Tampilan dihapus.'); },
      error: (error: unknown) => this.fail(error, 'Tampilan tidak dapat dihapus.'),
    });
  }

  private persist(input: { name: string; isDefault: boolean; configuration?: SavedViewConfiguration }, success: string): void {
    this.busy.set(true); this.message.set('');
    this.api.save({ resource: this.resource(), name: input.name, isDefault: input.isDefault, configuration: input.configuration ?? this.configuration() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (saved) => {
          this.busy.set(false);
          this.views.update((list) => {
            // The server clears the default flag on other views of this resource when a new default is saved.
            const others = list.filter((item) => item.id !== saved.id && item.name.toLowerCase() !== saved.name.toLowerCase())
              .map((item) => saved.isDefault ? { ...item, isDefault: false } : item);
            return [...others, { ...saved, resource: this.resource() }].sort((a, b) => a.name.localeCompare(b.name));
          });
          this.selectedId.set(saved.id); this.cancelNaming(); this.flash(success);
        },
        error: (error: unknown) => this.fail(error, 'Tampilan tidak dapat disimpan.'),
      });
  }
  private flash(text: string): void { this.isError.set(false); this.message.set(text); }
  private fail(error: unknown, fallback: string): void { this.busy.set(false); this.isError.set(true); this.message.set(apiErrorMessage(error, fallback)); }
}
