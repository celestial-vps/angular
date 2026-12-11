import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PosApiService } from '../../core/data-access/pos-api.service';
import { InventoryApiService } from '../../core/data-access/inventory-api.service';
import { CustomerEngagementApiService } from '../../core/data-access/customer-engagement-api.service';
import { CompatibleProduct, CustomerSaleSurvey, CustomerStockSubscription, CustomerWishlistItem } from '../../shared/models/customer-engagement.models';
import { Product } from '../../shared/models/pos.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink],
  selector: 'app-customer-engagement-page',
  styleUrl: './storefront.scss',
  templateUrl: './customer-engagement-page.html',
})
export class CustomerEngagementPage implements OnInit {
  private readonly catalog = inject(PosApiService);
  private readonly inventory = inject(InventoryApiService);
  private readonly api = inject(CustomerEngagementApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly products = signal<Product[]>([]);
  protected readonly wishlist = signal<CustomerWishlistItem[]>([]);
  protected readonly wishlistShare = signal<{ id: string; url: string; expiresAt: string } | null>(null);
  protected readonly subscriptions = signal<CustomerStockSubscription[]>([]);
  protected readonly surveys = signal<CustomerSaleSurvey[]>([]);
  protected readonly recommendations = signal<Record<string, CompatibleProduct[]>>({});
  protected readonly search = signal('');
  protected readonly ratings = signal<Record<string, number>>({});
  protected readonly reasons = signal<Record<string, string>>({});
  protected readonly error = signal('');
  protected readonly message = signal('');

  ngOnInit(): void {
    this.inventory.getPosWarehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (warehouses) => {
        const warehouse = warehouses.find((item) => item.isPosDefault) ?? warehouses[0];
        this.catalog.getProducts({
          page: 1,
          limit: 100,
          ...(warehouse ? { warehouseId: warehouse.id } : {}),
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (result) => this.products.set(result.data.filter((product) => product.active)),
          error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Katalog tidak dapat dimuat.')),
        });
      },
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Gudang POS tidak dapat dimuat.')),
    });
    this.refresh();
  }

  protected visibleProducts(): Product[] {
    const term = this.search().trim().toLowerCase();
    return this.products().filter((product) => !term || `${product.name} ${product.sku}`.toLowerCase().includes(term)).slice(0, 12);
  }

  protected refresh(): void {
    this.api.getWishlist().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (data) => this.wishlist.set(data) });
    this.api.getStockSubscriptions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (data) => this.subscriptions.set(data) });
    this.api.getSurveys().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (data) => this.surveys.set(data) });
  }

  protected saveFavorite(product: Product): void {
    this.api.addWishlist(product.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.message.set(`${product.name} disimpan ke wishlist.`); this.refresh(); },
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Produk tidak dapat disimpan.')),
    });
  }

  protected watchStock(product: Product): void {
    this.api.subscribeToStock(product.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.message.set(`Notifikasi stok ${product.name} diaktifkan.`); this.refresh(); },
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Notifikasi stok tidak dapat dibuat.')),
    });
  }

  protected removeFavorite(item: CustomerWishlistItem): void {
    this.api.removeWishlist(item.productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => this.refresh() });
  }

  protected createWishlistShare(): void {
    this.api.createWishlistShare().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (share) => {
        this.wishlistShare.set({
          id: share.id,
          url: `${window.location.origin}/shop/shared-wishlist/${share.token}`,
          expiresAt: share.expiresAt,
        });
        this.message.set('Tautan berbagi wishlist dibuat dan berlaku selama 30 hari.');
      },
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Tautan wishlist tidak dapat dibuat.')),
    });
  }

  protected async copyWishlistShare(): Promise<void> {
    const share = this.wishlistShare();
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share.url);
      this.message.set('Tautan wishlist disalin.');
    } catch {
      this.message.set('Salin tautan dari kolom berbagi wishlist.');
    }
  }

  protected revokeWishlistShare(): void {
    const share = this.wishlistShare();
    if (!share) return;
    this.api.revokeWishlistShare(share.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.wishlistShare.set(null); this.message.set('Tautan berbagi dinonaktifkan.'); },
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Tautan wishlist tidak dapat dinonaktifkan.')),
    });
  }

  protected cancelWatch(item: CustomerStockSubscription): void {
    this.api.cancelStockSubscription(item.productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: () => this.refresh() });
  }

  protected loadRecommendations(product: Product): void {
    this.api.getRecommendations(product.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => this.recommendations.update((items) => ({ ...items, [product.id]: data })),
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Rekomendasi tidak dapat dimuat.')),
    });
  }

  protected setRating(saleId: string, rating: number): void {
    this.ratings.update((values) => ({ ...values, [saleId]: rating }));
  }

  protected setReason(saleId: string, reason: string): void {
    this.reasons.update((values) => ({ ...values, [saleId]: reason }));
  }

  protected submitSurvey(survey: CustomerSaleSurvey): void {
    const rating = this.ratings()[survey.saleId];
    if (!rating) { this.error.set('Pilih rating sebelum mengirim survei.'); return; }
    this.api.submitSurvey({ saleId: survey.saleId, rating, reason: this.reasons()[survey.saleId]?.trim() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.message.set('Terima kasih atas masukan Anda.'); this.refresh(); },
        error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Survei tidak dapat dikirim.')),
      });
  }
}
