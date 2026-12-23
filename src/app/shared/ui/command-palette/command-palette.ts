import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { NavigationMenuApiService } from '../../../core/data-access/navigation-menu-api.service';
import { ADMIN_NAVIGATION_GROUPS } from '../../navigation/admin-navigation-groups';
import { CommandPaletteService } from './command-palette.service';
import { COMMON_ENTRIES, CommandEntry, entriesFromAdminGroups, entriesFromRoleMenus, filterEntries, mergeEntries } from './command-entries';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  selector: 'app-command-palette',
  template: `
    @if (palette.isOpen()) {
      <div class="cp-backdrop" (mousedown)="close()">
        <div class="cp-dialog" role="dialog" aria-modal="true" aria-label="Pencarian menu cepat" (mousedown)="$event.stopPropagation()">
          <input
            #searchInput
            class="cp-input"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="cp-listbox"
            [attr.aria-activedescendant]="activeId()"
            placeholder="Cari menu atau halaman..."
            autocomplete="off"
            [ngModel]="query()"
            (ngModelChange)="onQueryChange($event)"
            (keydown)="onInputKeydown($event)"
          />
          <ul class="cp-list" id="cp-listbox" role="listbox" aria-label="Hasil pencarian menu">
            @for (entry of results(); track entry.id; let index = $index) {
              <li
                role="option"
                class="cp-option"
                [id]="'cp-option-' + index"
                [class.active]="index === activeIndex()"
                [attr.aria-selected]="index === activeIndex()"
                (mouseenter)="activeIndex.set(index)"
                (click)="go(entry)"
              >
                <span class="cp-label">{{ entry.label }}</span>
                <span class="cp-group">{{ entry.group }}</span>
              </li>
            } @empty {
              <li class="cp-empty" role="option" aria-disabled="true">{{ loading() ? 'Memuat menu...' : 'Tidak ada menu yang cocok.' }}</li>
            }
          </ul>
          <footer class="cp-hint"><span>&uarr;&darr; pilih</span><span>Enter buka</span><span>Esc tutup</span></footer>
        </div>
      </div>
    }
  `,
  styles: `
    .cp-backdrop { position: fixed; inset: 0; z-index: 2000; display: flex; align-items: flex-start; justify-content: center; padding: 12vh 1rem 1rem; background: rgba(20, 24, 40, .45); }
    .cp-dialog { width: min(600px, 100%); overflow: hidden; border-radius: 14px; background: #fff; color: #242637; box-shadow: 0 24px 60px rgba(20, 24, 40, .35); }
    .cp-input { box-sizing: border-box; width: 100%; padding: 16px 18px; border: 0; border-bottom: 1px solid #e6e8f0; font: inherit; font-size: 16px; outline: none; }
    .cp-list { max-height: 50vh; margin: 0; padding: 6px; overflow-y: auto; list-style: none; }
    .cp-option { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border-radius: 8px; cursor: pointer; }
    .cp-option.active { background: #f2f0ff; }
    .cp-label { font-weight: 600; }
    .cp-group { color: #777a8e; font-size: 12px; white-space: nowrap; }
    .cp-empty { padding: 18px; color: #777a8e; text-align: center; }
    .cp-hint { display: flex; gap: 16px; padding: 8px 16px; border-top: 1px solid #e6e8f0; color: #777a8e; font-size: 12px; }
  `,
})
export class CommandPalette {
  protected readonly palette = inject(CommandPaletteService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly navigationApi = inject(NavigationMenuApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly query = signal('');
  protected readonly activeIndex = signal(0);
  protected readonly loading = signal(false);
  private readonly roleEntries = signal<CommandEntry[]>([]);
  private roleEntriesLoaded = false;
  private previouslyFocused: HTMLElement | null = null;

  protected readonly entries = computed(() => {
    const role = this.auth.user()?.role;
    const own = role === 'admin' ? entriesFromAdminGroups(ADMIN_NAVIGATION_GROUPS) : this.roleEntries();
    const supplier: CommandEntry[] = role === 'supplier' ? [{ id: 'supplier:orders', label: 'Pesanan Pembelian', group: 'PEMASOK', path: '/supplier/orders' }] : [];
    return mergeEntries(own, supplier, COMMON_ENTRIES);
  });
  protected readonly results = computed(() => filterEntries(this.entries(), this.query()));
  protected readonly activeId = computed(() => (this.results().length ? `cp-option-${this.activeIndex()}` : null));

  constructor() {
    effect(() => {
      if (this.palette.isOpen()) {
        this.previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        this.query.set(''); this.activeIndex.set(0);
        this.loadRoleEntries();
        queueMicrotask(() => this.searchInput()?.nativeElement.focus());
      } else if (this.previouslyFocused) {
        this.previouslyFocused.focus(); this.previouslyFocused = null;
      }
    });
    // Log out or switch user: drop the cached menus so another account never sees them.
    effect(() => { if (!this.auth.user()) { this.roleEntries.set([]); this.roleEntriesLoaded = false; this.palette.close(); } });
  }

  @HostListener('document:keydown', ['$event'])
  protected onDocumentKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.palette.toggle();
    } else if (event.key === 'Escape' && this.palette.isOpen()) {
      this.close();
    }
  }

  protected onQueryChange(value: string): void { this.query.set(value); this.activeIndex.set(0); }

  protected onInputKeydown(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown') { event.preventDefault(); if (count) this.moveTo((this.activeIndex() + 1) % count); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); if (count) this.moveTo((this.activeIndex() - 1 + count) % count); }
    else if (event.key === 'Enter') { event.preventDefault(); const entry = this.results()[this.activeIndex()]; if (entry) this.go(entry); }
  }

  protected go(entry: CommandEntry): void {
    this.palette.close();
    void this.router.navigateByUrl(entry.path);
  }
  protected close(): void { this.palette.close(); }

  private moveTo(index: number): void {
    this.activeIndex.set(index);
    document.getElementById(`cp-option-${index}`)?.scrollIntoView?.({ block: 'nearest' });
  }

  private loadRoleEntries(): void {
    const role = this.auth.user()?.role;
    if (this.roleEntriesLoaded || !role || role === 'admin' || role === 'supplier' || role === 'customer') return;
    this.roleEntriesLoaded = true; this.loading.set(true);
    this.navigationApi.getMyMenus().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (groups) => { this.loading.set(false); this.roleEntries.set(entriesFromRoleMenus(groups)); },
      error: () => { this.loading.set(false); this.roleEntriesLoaded = false; },
    });
  }
}
