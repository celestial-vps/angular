import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient, HttpParams } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { UiAdminShell } from '../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../shared/utils/api-error-message';

interface GlobalSearchResult {
  type: 'product' | 'sale' | 'customer' | 'supplier' | 'journal';
  id: string;
  title: string;
  reference: string | null;
  detail: string | null;
  path: string;
  updatedAt: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, UiAdminShell],
  selector: 'app-global-search-page',
  template: `
    <app-admin-shell title="Pencarian global"
      description="Temukan produk, transaksi, pelanggan, supplier, dan jurnal dari satu tempat."
      eyebrow="PENCARIAN" [errorMessage]="errorMessage()"
      (dismissError)="errorMessage.set('')">
      <form class="global-search-form" (ngSubmit)="search()">
        <label for="global-search-query">Kata kunci</label>
        <div>
          <input id="global-search-query" name="query" type="search" minlength="2" maxlength="100"
            required autocomplete="off" placeholder="Nama, SKU, nomor transaksi, atau deskripsi jurnal"
            [(ngModel)]="query" />
          <button type="submit" [disabled]="loading() || query.trim().length < 2">
            {{ loading() ? 'Mencari...' : 'Cari' }}
          </button>
        </div>
        <small>Pencarian dibatasi maksimal 30 hasil dan hanya tersedia untuk administrator.</small>
      </form>
      @if (searched()) {
        <section class="global-search-results" aria-live="polite">
          <h2>Hasil pencarian</h2>
          @for (result of results(); track result.type + result.id) {
            <a class="global-search-result" [routerLink]="result.path">
              <span class="result-type">{{ typeLabel(result.type) }}</span>
              <strong>{{ result.title }}</strong>
              <span>{{ result.reference || result.detail || result.id }}</span>
              <small>{{ result.detail || result.updatedAt }}</small>
            </a>
          } @empty {
            <p>Tidak ada hasil yang cocok.</p>
          }
        </section>
      }
    </app-admin-shell>
  `,
  styles: [`
    .global-search-form { display: grid; gap: 10px; max-width: 760px; padding: 20px; border: 1px solid #e4e7ef; border-radius: 12px; background: #fff; }
    .global-search-form > div { display: flex; gap: 10px; }
    .global-search-form input { flex: 1; min-width: 0; padding: 12px; border: 1px solid #cfd5e2; border-radius: 8px; font: inherit; }
    .global-search-form button { padding: 10px 18px; border: 0; border-radius: 8px; background: #5b4dcc; color: white; font: inherit; cursor: pointer; }
    .global-search-form button:disabled { opacity: .6; cursor: wait; }
    .global-search-form small, .global-search-result small { color: #687087; }
    .global-search-results { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; margin-top: 24px; }
    .global-search-results h2 { grid-column: 1 / -1; }
    .global-search-result { display: grid; gap: 6px; padding: 16px; border: 1px solid #e4e7ef; border-radius: 10px; background: #fff; color: inherit; text-decoration: none; }
    .global-search-result:hover, .global-search-result:focus-visible { border-color: #5b4dcc; outline: 2px solid #5b4dcc; }
    .result-type { color: #5b4dcc; font-size: 12px; font-weight: 700; text-transform: uppercase; }
  `],
})
export class GlobalSearchPage {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  protected query = '';
  protected readonly results = signal<GlobalSearchResult[]>([]);
  protected readonly loading = signal(false);
  protected readonly searched = signal(false);
  protected readonly errorMessage = signal('');

  protected search(): void {
    const query = this.query.trim();
    if (query.length < 2 || query.length > 100) {
      this.errorMessage.set('Kata pencarian harus berisi 2-100 karakter.');
      return;
    }
    this.loading.set(true);
    this.searched.set(true);
    this.errorMessage.set('');
    const params = new HttpParams().set('q', query);
    this.http.get<{ data: GlobalSearchResult[] }>('/api/v1/search', { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(map((response) => response.data))
      .subscribe({
        next: (results) => {
          this.results.set(results);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'Pencarian gagal dimuat.'));
          this.loading.set(false);
        },
      });
  }

  protected typeLabel(type: GlobalSearchResult['type']): string {
    const labels: Record<GlobalSearchResult['type'], string> = {
      product: 'Produk',
      sale: 'Transaksi',
      customer: 'Pelanggan',
      supplier: 'Supplier',
      journal: 'Jurnal',
    };
    return labels[type];
  }
}
