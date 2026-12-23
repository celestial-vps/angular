import { JsonPipe, KeyValuePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiCatalogDocument, ApiCatalogOperation, PlatformGovernanceApiService } from '../../../../core/data-access/platform-governance-api.service';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

export interface CatalogEntry {
  key: string; method: string; path: string; group: string; operation: ApiCatalogOperation; example: unknown;
}
const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);

export function flattenCatalog(document: ApiCatalogDocument): CatalogEntry[] {
  const entries: CatalogEntry[] = [];
  for (const [path, operations] of Object.entries(document.paths ?? {})) {
    for (const [method, operation] of Object.entries(operations)) {
      if (!HTTP_METHODS.has(method)) continue;
      const content = operation.requestBody?.content?.['application/json'];
      entries.push({
        key: `${method} ${path}`, method: method.toUpperCase(), path,
        group: path.split('/').filter(Boolean)[0] ?? '/', operation, example: content?.example ?? content?.schema ?? null,
      });
    }
  }
  return entries.sort((a, b) => a.group.localeCompare(b.group) || a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, JsonPipe, KeyValuePipe, UiAdminShell],
  selector: 'app-api-catalog-page',
  templateUrl: './api-catalog-page.html',
  styleUrl: './api-catalog-page.scss',
})
export class ApiCatalogPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly api = inject(PlatformGovernanceApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly document = signal<ApiCatalogDocument | null>(null);
  protected readonly entries = computed(() => { const doc = this.document(); return doc ? flattenCatalog(doc) : []; });
  protected readonly groups = computed(() => [...new Set(this.entries().map((entry) => entry.group))]);
  protected readonly search = signal('');
  protected readonly group = signal('');
  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const group = this.group();
    return this.entries().filter((entry) =>
      (!group || entry.group === group) &&
      (!term || `${entry.method} ${entry.path} ${entry.operation.summary} ${(entry.operation['x-permissions'] ?? []).join(' ')}`.toLowerCase().includes(term)));
  });
  protected readonly expanded = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  ngOnInit(): void { this.load(); }

  protected load(): void {
    this.loading.set(true); this.errorMessage.set('');
    this.api.getApiCatalog().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (document) => { this.loading.set(false); this.document.set(document); },
      error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, 'Katalog API tidak dapat dimuat.')); },
    });
  }
  protected toggle(key: string): void { this.expanded.update((current) => current === key ? null : key); }
  protected hasExample(entry: CatalogEntry): boolean { return entry.example !== null && entry.example !== undefined; }
  protected curl(entry: CatalogEntry): string {
    const url = `${location.origin}/api/v1${entry.path}`;
    const lines = [`curl -X ${entry.method} "${url}"`, `  -H "Authorization: Bearer <TOKEN>"`];
    if (this.hasExample(entry) && entry.method !== 'GET') {
      lines.push(`  -H "Content-Type: application/json"`, `  -d '${JSON.stringify(entry.example)}'`);
    }
    return lines.join(' \\\n');
  }
  protected async copy(text: string): Promise<void> {
    try { await navigator.clipboard.writeText(text); this.successMessage.set('Disalin ke clipboard.'); }
    catch { this.errorMessage.set('Clipboard tidak dapat diakses. Salin secara manual.'); }
  }
  protected download(): void {
    const document = this.document();
    if (!document) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' }));
    const link = globalThis.document.createElement('a');
    link.href = url; link.download = 'retail-pos-api-catalog.json'; link.click();
    URL.revokeObjectURL(url);
  }

  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }
}
