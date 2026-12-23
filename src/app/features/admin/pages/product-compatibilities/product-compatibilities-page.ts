import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { CustomerEngagementApiService, ProductCompatibilityPair } from '../../../../core/data-access/customer-engagement-api.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { Product } from '../../../../shared/models/product.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';

type Picker = 'base' | 'partner';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, UiAdminShell],
  selector: 'app-product-compatibilities-page',
  templateUrl: './product-compatibilities-page.html',
  styleUrl: './product-compatibilities-page.scss',
})
export class ProductCompatibilitiesPage {
  private readonly auth = inject(AuthService);
  private readonly api = inject(CustomerEngagementApiService);
  private readonly products = inject(PosApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly baseSearch = signal('');
  protected readonly baseResults = signal<Product[]>([]);
  protected readonly baseProduct = signal<Product | null>(null);
  protected readonly pairs = signal<ProductCompatibilityPair[]>([]);
  protected readonly partnerSearch = signal('');
  protected readonly partnerResults = signal<Product[]>([]);
  protected readonly partnerProduct = signal<Product | null>(null);
  protected readonly note = signal('');
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');

  protected search(picker: Picker): void {
    const term = (picker === 'base' ? this.baseSearch() : this.partnerSearch()).trim();
    if (term.length < 2) { this.errorMessage.set('Ketik minimal 2 karakter untuk mencari produk.'); return; }
    this.errorMessage.set('');
    this.run(this.products.getProducts({ search: term, limit: 10, page: 1 }), (page) => {
      const results = picker === 'partner' ? page.data.filter((item) => item.id !== this.baseProduct()?.id) : page.data;
      (picker === 'base' ? this.baseResults : this.partnerResults).set(results);
    }, 'Produk tidak dapat dicari.');
  }

  protected selectBase(product: Product): void {
    this.baseProduct.set(product); this.baseResults.set([]); this.baseSearch.set('');
    this.partnerProduct.set(null); this.partnerResults.set([]); this.note.set('');
    this.loadPairs();
  }
  protected selectPartner(product: Product): void { this.partnerProduct.set(product); this.partnerResults.set([]); this.partnerSearch.set(''); }
  protected clearBase(): void { this.baseProduct.set(null); this.pairs.set([]); this.partnerProduct.set(null); }

  protected loadPairs(): void {
    const base = this.baseProduct();
    if (!base) return;
    this.run(this.api.listCompatibilities(base.id), (rows) => this.pairs.set(rows), 'Daftar produk kompatibel tidak dapat dimuat.');
  }

  protected alreadyPaired(): boolean {
    const partner = this.partnerProduct();
    return !!partner && this.pairs().some((pair) => pair.productId === partner.id);
  }

  protected addPair(): void {
    const base = this.baseProduct(); const partner = this.partnerProduct();
    if (!base || !partner) { this.errorMessage.set('Pilih produk utama dan produk pasangannya.'); return; }
    const updating = this.alreadyPaired();
    this.save(this.api.addCompatibility({ productId: base.id, compatibleProductId: partner.id, note: this.note().trim() }), () => {
      this.successMessage.set(updating ? `Catatan untuk ${partner.name} diperbarui.` : `${partner.name} ditandai kompatibel dengan ${base.name}.`);
      this.partnerProduct.set(null); this.note.set('');
      this.loadPairs();
    }, 'Pasangan kompatibel tidak dapat disimpan.');
  }

  protected removePair(pair: ProductCompatibilityPair): void {
    if (!confirm(`Hapus ${pair.name} dari daftar produk kompatibel?`)) return;
    this.save(this.api.removeCompatibility(pair.id), () => {
      this.pairs.update((rows) => rows.filter((row) => row.id !== pair.id));
      this.successMessage.set(`${pair.name} dihapus dari daftar kompatibel.`);
    }, 'Pasangan kompatibel tidak dapat dihapus.');
  }

  protected logout(): void { this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(); }
  protected dismissError(): void { this.errorMessage.set(''); }
  protected dismissSuccess(): void { this.successMessage.set(''); }

  private run<T>(source: Observable<T>, onNext: (value: T) => void, fallback: string): void {
    this.loading.set(true);
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => { this.loading.set(false); onNext(value); },
      error: (error: unknown) => { this.loading.set(false); this.errorMessage.set(apiErrorMessage(error, fallback)); },
    });
  }
  private save<T>(source: Observable<T>, onNext: (value: T) => void, fallback: string): void {
    this.saving.set(true); this.errorMessage.set(''); this.successMessage.set('');
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => { this.saving.set(false); onNext(value); },
      error: (error: unknown) => { this.saving.set(false); this.errorMessage.set(apiErrorMessage(error, fallback)); },
    });
  }
}
