import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CustomerEngagementApiService } from '../../core/data-access/customer-engagement-api.service';
import { SharedCustomerWishlist } from '../../shared/models/customer-engagement.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, RouterLink],
  selector: 'app-shared-wishlist-page',
  template: `
    <main class="store-page">
      <header class="store-header"><a class="store-brand" routerLink="/shop">KASIR<span>.</span></a></header>
      <section class="store-hero"><p class="store-eyebrow">WISHLIST DIBAGIKAN</p><h1>Daftar produk</h1>
        @if (wishlist(); as list) { <p>Tautan berlaku sampai {{ list.expiresAt | date:'mediumDate' }}.</p> }
      </section>
      @if (error()) { <p class="store-error" role="alert">{{ error() }}</p> }
      @if (wishlist(); as list) {
        <section class="engagement-section">
          @for (item of list.items; track item.productId) {
            <article class="engagement-row"><div><strong>{{ item.name }}</strong><p class="muted">{{ item.sku }} · Rp{{ item.currentPrice | number:'1.0-0' }} · {{ item.stock > 0 ? item.stock + ' tersedia' : 'Stok habis' }}</p></div></article>
          } @empty { <p>Wishlist ini tidak memiliki produk aktif.</p> }
          <a class="store-button" routerLink="/shop">Lihat katalog</a>
        </section>
      }
    </main>
  `,
  styles: [`.engagement-section { max-width: 860px; margin: 24px auto; }`],
})
export class SharedWishlistPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CustomerEngagementApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly wishlist = signal<SharedCustomerWishlist | null>(null);
  protected readonly error = signal('');

  ngOnInit(): void {
    const token = this.route.snapshot.paramMap.get('token');
    if (!token) {
      this.error.set('Tautan wishlist tidak lengkap.');
      return;
    }
    this.api.getSharedWishlist(token).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (wishlist) => this.wishlist.set(wishlist),
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Tautan wishlist tidak berlaku atau sudah kedaluwarsa.')),
    });
  }
}
