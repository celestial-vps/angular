import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingApiService } from '../../../../core/data-access/accounting-api.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { PosOperationsApiService } from '../../../../core/data-access/pos-operations-api.service';
import { OfflineCheckoutStore, LocalOfflineCheckout } from '../../../../core/data-access/offline-checkout-store.service';
import { AppNavigation } from '../../../../shared/navigation/app-navigation';
import { CUSTOMER_REPOSITORY } from '../../../admin/application/customer-repository.token';
import { POS_REPOSITORY } from '../../application/pos-repository.token';
import { UiControl } from '../../../../shared/ui/control/ui-control';
import { User } from '../../../../shared/models/identity.models';
import { CheckoutRequest, Product, Sale } from '../../../../shared/models/pos.models';
import { Customer } from '../../../admin/domain/models/customer.models';
import { InventoryWarehouse, PosInventoryReservation } from '../../../admin/domain/models/inventory.models';
import { UiAlert } from '../../../../shared/ui/alert/ui-alert';
import { UiBadge } from '../../../../shared/ui/badge/ui-badge';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiButtonDirective } from '../../../../shared/ui/button/ui-button.directive';
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { CashierShift, PosBusinessPolicy, PosGiftCard, PosPriceRule, PosPromotion } from '../../../../shared/models/pos-operations.models';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppNavigation,
    DatePipe,
    FormsModule,
    UiAlert,
    UiBadge,
    UiButton,
    UiButtonDirective,
    UiControl,
    UiSpinner,
  ],
  selector: 'app-cashier-page',
  styleUrl: './cashier-page.scss',
  templateUrl: './cashier-page.html',
})
export class CashierPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = inject(POS_REPOSITORY);
  private readonly accountingApi = inject(AccountingApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly posOperationsApi = inject(PosOperationsApiService);
  private readonly offlineStore = inject(OfflineCheckoutStore);
  private readonly customerRepository = inject(CUSTOMER_REPOSITORY);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchRequests = new Subject<{
    page: number;
    search: string;
    append: boolean;
    warehouseId?: string;
  }>();
  private readonly priceQuoteRequests = new Subject<{
    productIds: string[];
    customerId?: string;
    warehouseId?: string;
    channel: PosPriceRule['channel'];
  }>();
  private productObserver: IntersectionObserver | null = null;
  private readonly syncingOfflineIds = new Set<string>();
  protected readonly canCreateSales = computed(() =>
    ['admin', 'cashier', 'kasir', 'salesman'].includes(this.auth.user()?.role ?? ''),
  );

  protected readonly products = signal<Product[]>([]);
  protected readonly customers = signal<Customer[]>([]);
  protected readonly selectedCustomerId = signal('');
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly reservations = signal<PosInventoryReservation[]>([]);
  protected readonly selectedWarehouseId = signal('');
  protected readonly cashierShift = signal<CashierShift | null>(null);
  protected readonly loyaltyPolicy = signal<PosBusinessPolicy | null>(null);
  protected readonly openingFloat = signal<number | null>(null);
  protected readonly countedCash = signal<number | null>(null);
  protected readonly validOpeningFloat = computed(() => {
    const openingFloat = this.openingFloat();
    return openingFloat !== null && Number.isFinite(openingFloat) && openingFloat >= 0;
  });
  protected readonly activePromotions = signal<PosPromotion[]>([]);
  protected readonly couponCode = signal('');
  protected readonly loyaltyPointsToRedeem = signal(0);
  protected readonly salesChannel = signal<'in_store' | 'online' | 'phone' | 'marketplace'>('in_store');
  protected readonly fulfillmentType = signal<'counter' | 'pickup' | 'delivery'>('counter');
  protected readonly recipientName = signal('');
  protected readonly deliveryAddress = signal('');
  protected readonly pickupLocation = signal('');
  protected readonly offlineQueue = signal<LocalOfflineCheckout[]>([]);
  protected readonly offlineMessage = signal('');
  protected readonly isOnline = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  protected readonly shiftReconciliation = signal<CashierShift | null>(null);
  protected readonly warehousesLoaded = signal(false);
  protected readonly productTotal = signal(0);
  protected readonly productPage = signal(1);
  protected readonly productPageSize = 30;
  protected readonly cart = signal<CartLine[]>([]);
  protected readonly currentPrices = signal<Record<string, number>>({});
  protected readonly minimumQuantities = signal<Record<string, number>>({});
  protected readonly priceQuoteLoading = signal(false);
  protected readonly priceQuoteLoaded = signal(true);
  protected readonly searchTerm = signal('');
  protected readonly selectedCategory = signal('Semua');
  protected readonly paymentAmount = signal<number | null>(null);
  protected readonly paymentMethod = signal<'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'gift_card' | 'store_credit' | 'on_account'>('cash');
  protected readonly paymentConfirmed = signal(false);
  protected readonly giftCardCode = signal('');
  protected readonly giftCard = signal<PosGiftCard | null>(null);
  protected readonly giftCardLoading = signal(false);
  protected readonly storeCreditAmount = signal<number | null>(null);
  protected readonly discountAmount = signal<number | null>(null);
  protected readonly taxRate = signal(0);
  protected readonly taxRateLoaded = signal(false);
  protected readonly loyaltyPolicyLoaded = signal(false);
  protected readonly loadingProducts = signal(false);
  protected readonly loadingCustomers = signal(false);
  protected readonly apiConnected = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successSale = signal<Sale | null>(null);
  protected readonly voidReasonDraft = signal('');
  protected readonly voidRequestSaving = signal(false);
  protected readonly voidRequestSubmitted = signal(false);
  protected readonly voidRequestMessage = signal('');
  protected readonly dailyReport = signal<{ transactions: number; grossTotal: number } | null>(
    null,
  );
  protected readonly categories = computed(() => [
    'Semua',
    ...new Set(
      this.products()
        .map((product) => product.category)
        .filter(Boolean),
    ),
  ]);
  protected readonly filteredProducts = computed(() => {
    const query = this.searchTerm().trim().toLocaleLowerCase('id-ID');
    const category = this.selectedCategory();
    return this.products().filter((product) => {
      const matchesQuery =
        !query ||
        product.name.toLocaleLowerCase('id-ID').includes(query) ||
        product.sku.toLocaleLowerCase('id-ID').includes(query);
      return (
        product.active && matchesQuery && (category === 'Semua' || product.category === category)
      );
    });
  });
  protected readonly productPageCount = computed(() =>
    Math.max(1, Math.ceil(this.productTotal() / this.productPageSize)),
  );
  protected readonly hasMoreProducts = computed(
    () => this.productPage() < this.productPageCount(),
  );
  protected readonly activeCustomers = computed(() =>
    this.customers().filter((customer) => customer.active),
  );
  protected readonly selectedCustomer = computed(() =>
    this.activeCustomers().find((customer) => customer.id === this.selectedCustomerId()) ?? null,
  );
  protected readonly itemCount = computed(() =>
    this.cart().reduce((sum, line) => sum + line.quantity, 0),
  );
  protected readonly subtotal = computed(() =>
    this.cart().reduce((sum, line) => sum + this.unitPrice(line.product) * line.quantity, 0),
  );
  protected readonly couponPromotion = computed(() => {
    const code = this.couponCode().trim().toUpperCase();
    return this.activePromotions().find((promotion) =>
      promotion.code === code && promotion.active &&
      ['percent', 'amount'].includes(promotion.promotionType) &&
      Date.now() >= Date.parse(promotion.startsAt) && Date.now() < Date.parse(promotion.endsAt) &&
      (!promotion.maxRedemptions || promotion.redemptionCount < promotion.maxRedemptions));
  });
  protected readonly eligibleFixedPricePromotions = computed(() => {
    const now = Date.now();
    const cartProductIds = new Set(this.cart().map((line) => line.product.id));
    return this.activePromotions().filter((promotion) =>
      promotion.active && promotion.promotionType === 'fixed_price' &&
      promotion.productId !== null && cartProductIds.has(promotion.productId) &&
      now >= Date.parse(promotion.startsAt) && now < Date.parse(promotion.endsAt) &&
      (!promotion.maxRedemptions || promotion.redemptionCount < promotion.maxRedemptions));
  });
  protected readonly eligibleBundlePromotions = computed(() => {
    const now = Date.now();
    const quantities = new Map(this.cart().map((line) => [line.product.id, line.quantity]));
    return this.activePromotions().filter((promotion) =>
      promotion.active && promotion.promotionType === 'bundle_amount' &&
      Boolean(promotion.bundleItems?.length) &&
      promotion.bundleItems!.every((item) => (quantities.get(item.productId) ?? 0) >= item.quantity) &&
      now >= Date.parse(promotion.startsAt) && now < Date.parse(promotion.endsAt) &&
      (!promotion.maxRedemptions || promotion.redemptionCount < promotion.maxRedemptions));
  });
  protected readonly promotionSelection = computed(() => {
    const coupon = this.couponPromotion() ?? null;
    const eligible = this.eligibleFixedPricePromotions();
    const savings = (promotion: PosPromotion): number => {
      const line = this.cart().find((candidate) => candidate.product.id === promotion.productId);
      return line
        ? Math.max(0, this.unitPrice(line.product) - Number(promotion.value)) * line.quantity
        : 0;
    };
    const bestByProduct = new Map<string, PosPromotion>();
    for (const promotion of eligible.filter((candidate) => candidate.stackable)) {
      const productId = promotion.productId;
      if (!productId) continue;
      const current = bestByProduct.get(productId);
      if (!current || savings(promotion) > savings(current) ||
          (savings(promotion) === savings(current) && promotion.id.localeCompare(current.id) < 0)) {
        bestByProduct.set(productId, promotion);
      }
    }
    const compatibleOffers = [...bestByProduct.values()];
    const offerSavings = compatibleOffers.reduce((sum, promotion) => sum + savings(promotion), 0);
    const bundleSavings = (promotion: PosPromotion): number => {
      const bundleItems = promotion.bundleItems ?? [];
      const quantities = new Map(this.cart().map((line) => [line.product.id, line.quantity]));
      const sets = Math.min(...bundleItems.map((item) =>
        Math.floor((quantities.get(item.productId) ?? 0) / item.quantity)));
      const bundleSubtotal = bundleItems.reduce((sum, item) => {
        const line = this.cart().find((candidate) => candidate.product.id === item.productId);
        return sum + (line ? this.unitPrice(line.product) * item.quantity * sets : 0);
      }, 0);
      return Math.min(Number(promotion.value) * sets, bundleSubtotal);
    };
    const choices: Array<{
      offers: PosPromotion[];
      coupon: PosPromotion | null;
      bundle: PosPromotion | null;
      discount: number;
    }> = [{ offers: compatibleOffers, coupon: null, bundle: null, discount: offerSavings }];
    for (const promotion of eligible.filter((candidate) => !candidate.stackable)) {
      if (promotion.promotionType === 'fixed_price') {
        choices.push({ offers: [promotion], coupon: null, bundle: null, discount: savings(promotion) });
      }
    }
    for (const promotion of this.eligibleBundlePromotions()) {
      choices.push({ offers: [], coupon: null, bundle: promotion, discount: bundleSavings(promotion) });
    }
    if (coupon) {
      const couponOnlyDiscount = this.discountForCoupon(coupon, []);
      if (couponOnlyDiscount !== null) {
        choices.push({ offers: [], coupon, bundle: null, discount: couponOnlyDiscount });
      }
      if (coupon.stackable && compatibleOffers.length) {
        const stackedCouponDiscount = this.discountForCoupon(coupon, compatibleOffers);
        if (stackedCouponDiscount !== null) {
          choices.push({
            offers: compatibleOffers,
            coupon,
            bundle: null,
            discount: offerSavings + stackedCouponDiscount,
          });
        }
      }
    }
    return choices.reduce((best, choice) => choice.discount > best.discount ? choice : best, choices[0]);
  });
  protected readonly selectedFixedPricePromotions = computed(() => this.promotionSelection().offers);
  protected readonly selectedCouponPromotion = computed(() => this.promotionSelection().coupon);
  protected readonly selectedBundlePromotion = computed(() => this.promotionSelection().bundle);
  protected readonly offerDiscount = computed(() => this.selectedFixedPricePromotions().reduce((sum, promotion) => {
    const line = this.cart().find((candidate) => candidate.product.id === promotion.productId);
    return line
      ? sum + Math.max(0, this.unitPrice(line.product) - Number(promotion.value)) * line.quantity
      : sum;
  }, 0));
  protected readonly couponDiscount = computed(() => {
    const coupon = this.selectedCouponPromotion();
    if (!coupon) return 0;
    return this.discountForCoupon(coupon, this.selectedFixedPricePromotions()) ?? 0;
  });
  protected readonly bundleDiscount = computed(() => {
    const promotion = this.selectedBundlePromotion();
    if (!promotion) return 0;
    const items = promotion.bundleItems ?? [];
    const quantities = new Map(this.cart().map((line) => [line.product.id, line.quantity]));
    const sets = Math.min(...items.map((item) =>
      Math.floor((quantities.get(item.productId) ?? 0) / item.quantity)));
    const bundleSubtotal = items.reduce((sum, item) => {
      const line = this.cart().find((candidate) => candidate.product.id === item.productId);
      return sum + (line ? this.unitPrice(line.product) * item.quantity * sets : 0);
    }, 0);
    return Math.min(Number(promotion.value) * sets, bundleSubtotal);
  });
  protected readonly loyaltyDiscount = computed(() =>
    this.loyaltyPointsToRedeem() * Number(this.loyaltyPolicy()?.currencyPerPoint ?? 0),
  );
  protected readonly discount = computed(() => {
    return Math.min(this.subtotal(), Math.max(0,
      (this.discountAmount() ?? 0) + this.offerDiscount() + this.couponDiscount() +
      this.bundleDiscount() + this.loyaltyDiscount(),
    ));
  });
  protected readonly total = computed(() => this.subtotal() - this.discount());
  protected readonly taxAmount = computed(() => {
    const taxableCents = Math.round((this.subtotal() - this.discount()) * 100);
    const rateBasisPoints = Math.round(this.taxRate() * 100);
    return Math.round(taxableCents * rateBasisPoints / 10000) / 100;
  });
  protected readonly totalWithTax = computed(() => this.total() + this.taxAmount());
  protected readonly giftCardAmount = computed(() => Math.min(
    Number(this.giftCard()?.balance ?? 0),
    this.totalWithTax(),
  ));
  protected readonly storeCreditTender = computed(() =>
    this.paymentMethod() === 'store_credit'
      ? this.totalWithTax()
      : Math.max(0, this.storeCreditAmount() ?? 0),
  );
  protected readonly remainingPayment = computed(() =>
    this.paymentMethod() === 'on_account'
      ? 0
      : Math.max(0, this.totalWithTax() - this.giftCardAmount() - this.storeCreditTender()),
  );
  protected readonly change = computed(() =>
    this.paymentMethod() === 'on_account'
      ? 0
      : Math.max(0, (this.paymentAmount() ?? 0) - this.remainingPayment()),
  );
  protected readonly firstName = computed(
    () => this.auth.user()?.name.trim().split(/\s+/)[0] ?? 'Kasir',
  );
  protected readonly todayLabel = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
  protected readonly todayLongLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
  protected readonly formatMoney = formatMoney;

  private discountForCoupon(coupon: PosPromotion, offers: PosPromotion[]): number | null {
    const eligibleSubtotal = this.cart().reduce((sum, line) => {
      if (coupon.productId && coupon.productId !== line.product.id) return sum;
      const fixedOffer = offers.find((promotion) => promotion.productId === line.product.id);
      const unitPrice = this.unitPrice(line.product);
      return sum + (fixedOffer ? Math.min(unitPrice, Number(fixedOffer.value)) : unitPrice) * line.quantity;
    }, 0);
    if (eligibleSubtotal < Number(coupon.minimumSubtotal)) return null;
    return coupon.promotionType === 'percent'
      ? Math.round(eligibleSubtotal * Number(coupon.value) / 100)
      : Math.min(eligibleSubtotal, Number(coupon.value));
  }

  @ViewChild('productLoadMore')
  set productLoadMore(element: ElementRef<HTMLElement> | undefined) {
    this.productObserver?.disconnect();
    this.productObserver = null;
    if (!element || typeof IntersectionObserver === 'undefined') return;

    this.productObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) this.loadNextProductPage();
      },
      { rootMargin: '0px 0px 300px 0px' },
    );
    this.productObserver.observe(element.nativeElement);
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.productObserver?.disconnect());
    this.searchRequests
      .pipe(
        debounceTime(250),
        switchMap((query) =>
          this.api.getProducts({
            page: query.page,
            limit: this.productPageSize,
            search: query.search,
            ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
          }).pipe(
            map((response) => ({ response, append: query.append })),
            catchError((error: unknown) => {
              this.apiConnected.set(false);
              this.handleError(error, 'Produk gagal dimuat. Periksa koneksi backend.');
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ response, append }) => {
          this.products.update((current) => {
            if (!append) return response.data;
            const existingIds = new Set(current.map((product) => product.id));
            return [...current, ...response.data.filter((product) => !existingIds.has(product.id))];
          });
    this.priceQuoteRequests
          .pipe(
            debounceTime(100),
            switchMap((request) => this.posOperationsApi.quoteCurrentPrices(request).pipe(
              map((quotes) => ({ quotes })),
              catchError((error: unknown) => {
                this.priceQuoteLoaded.set(false);
                this.priceQuoteLoading.set(false);
                this.handleError(error, 'Harga kanal/cabang gagal diperiksa.');
                return of(null);
              }),
            )),
            takeUntilDestroyed(this.destroyRef),
          )
          .subscribe((result) => {
            if (!result) return;
            this.currentPrices.set(Object.fromEntries(
              result.quotes.map((quote) => [quote.productId, Number(quote.unitPrice)]),
            ));
            this.minimumQuantities.set(Object.fromEntries(
              result.quotes.map((quote) => [quote.productId, quote.minimumQuantity ?? 1]),
            ));
            this.minimumQuantities.set(Object.fromEntries(
              result.quotes.map((quote) => [quote.productId, quote.minimumQuantity ?? 1]),
            ));
            this.priceQuoteLoaded.set(true);
            this.priceQuoteLoading.set(false);
          });
          this.productTotal.set(response.pagination.total);
          this.apiConnected.set(true);
          this.loadingProducts.set(false);
          if (!this.categories().includes(this.selectedCategory()))
            this.selectedCategory.set('Semua');
        },
      });
    if (this.auth.user()) {
      if (this.canCreateSales()) this.loadCurrentShift();
      this.inventoryApi.getPosWarehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (warehouses) => {
          this.warehouses.set(warehouses);
          const defaultWarehouseId =
            warehouses.find((warehouse) => warehouse.isPosDefault)?.id ?? warehouses[0]?.id ?? '';
          this.selectedWarehouseId.set(defaultWarehouseId);
          this.warehousesLoaded.set(true);
          this.loadReservations(defaultWarehouseId);
          this.loadWorkspace();
        },
        error: (error: unknown) => {
          this.warehousesLoaded.set(true);
          this.loadWorkspace();
          this.handleError(error, 'Daftar gudang POS gagal dimuat.');
        },
      });
      if (['admin', 'cashier', 'kasir', 'salesman'].includes(this.auth.user()?.role ?? '')) this.loadCustomers();
      if (this.canCreateSales()) {
        this.posOperationsApi.getActivePromotions().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (promotions) => this.activePromotions.set(promotions),
          error: (error: unknown) => this.handleError(error, 'Promosi aktif gagal dimuat.'),
        });
      }
      this.posOperationsApi.getBusinessPolicy().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (policy) => {
          this.loyaltyPolicy.set(policy);
          this.loyaltyPolicyLoaded.set(true);
        },
        error: (error: unknown) => this.handleError(error, 'Kebijakan loyalty gagal dimuat.'),
      });
      this.accountingApi.getPosSettings().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (settings) => {
          this.taxRate.set(Number(settings.taxRate));
          this.taxRateLoaded.set(true);
        },
        error: (error: unknown) => this.handleError(error, 'Pengaturan pajak POS gagal dimuat.'),
      });
    }
    const userId = this.auth.user()?.id;
    if (userId) void this.loadOfflineQueue(String(userId));
    const onOnline = () => {
      this.isOnline.set(true);
      this.refreshPriceQuote();
      if (userId) void this.syncOfflineQueue(String(userId));
    };
    const onOffline = () => this.isOnline.set(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
    this.cart.set([]);
    this.refreshPriceQuote();
    this.products.set([]);
    this.customers.set([]);
    this.selectedCustomerId.set('');
    this.selectedWarehouseId.set('');
    this.warehouses.set([]);
    this.reservations.set([]);
    this.dailyReport.set(null);
    this.successSale.set(null);
    this.cashierShift.set(null);
  }

  protected openCashierShift(): void {
    const openingFloat = this.openingFloat();
    if (openingFloat === null || !Number.isFinite(openingFloat) || openingFloat < 0) {
      this.errorMessage.set('Masukkan saldo awal kas yang valid.');
      return;
    }
    this.errorMessage.set('');
    this.posOperationsApi.openShift({
      warehouseId: this.selectedWarehouseId() || undefined,
      openingFloat: String(openingFloat),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (shift) => {
        this.cashierShift.set(shift);
        this.openingFloat.set(null);
        this.offlineMessage.set('Shift kasir berhasil dibuka.');
      },
      error: (error: unknown) => this.handleError(error, 'Shift kasir gagal dibuka.'),
    });
  }

  protected closeCashierShift(): void {
    const shift = this.cashierShift();
    const countedCash = this.countedCash();
    if (!shift || countedCash === null || countedCash < 0) {
      this.errorMessage.set('Masukkan hasil hitung kas sebelum menutup shift.');
      return;
    }
    const pending = this.offlineQueue().some((entry) =>
      entry.sale.cashierShiftId === shift.id &&
      (entry.status === 'queued' || entry.status === 'needs_review'),
    );
    if (pending) {
      this.errorMessage.set('Sinkronkan transaksi offline pada shift ini sebelum rekonsiliasi kas.');
      return;
    }
    this.posOperationsApi.closeShift(shift.id, { countedCash: String(countedCash) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (closed) => {
          this.shiftReconciliation.set(closed);
          this.cashierShift.set(null);
          this.countedCash.set(null);
          this.offlineMessage.set(`Rekonsiliasi selesai. Selisih kas: ${this.formatMoney(closed.cashDifference ?? 0)}.`);
        },
        error: (error: unknown) => this.handleError(error, 'Shift kasir gagal ditutup.'),
      });
  }

  protected syncQueuedSale(entry: LocalOfflineCheckout): void {
    this.syncOneOfflineSale(entry);
  }

  private loadCurrentShift(): void {
    this.posOperationsApi.getCurrentShift().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (shift) => this.cashierShift.set(shift),
      error: (error: unknown) => this.handleError(error, 'Shift kasir gagal dimuat.'),
    });
  }

  private async loadOfflineQueue(userId: string): Promise<void> {
    try {
      this.offlineQueue.set(await this.offlineStore.list(userId));
    } catch (error) {
      this.handleError(error, 'Antrean offline tidak dapat dibaca dari penyimpanan browser.');
    }
  }

  private async syncOfflineQueue(userId: string): Promise<void> {
    if (!this.isOnline()) return;
    try {
      const entries = await this.offlineStore.list(userId);
      for (const entry of entries.filter((item) => item.status === 'queued')) this.syncOneOfflineSale(entry);
    } catch (error) {
      this.handleError(error, 'Antrean offline tidak dapat dibaca untuk sinkronisasi.');
    }
  }

  private syncOneOfflineSale(entry: LocalOfflineCheckout): void {
    if (!this.isOnline() || this.syncingOfflineIds.has(entry.id)) return;
    this.syncingOfflineIds.add(entry.id);
    this.posOperationsApi.enqueueOfflineSale({
      idempotencyKey: entry.idempotencyKey,
      sale: entry.sale,
    }).pipe(
      switchMap((queued) => this.posOperationsApi.syncOfflineSale(queued.id)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (synced) => {
        this.syncingOfflineIds.delete(entry.id);
        const status = synced.status === 'failed' || synced.status === 'needs_review'
          ? synced.status
          : synced.status === 'queued' ? 'queued' : 'payment_pending';
        void this.offlineStore.update(entry.id, {
          status,
          error: synced.errorMessage ?? undefined,
        }).catch((error: unknown) => this.handleError(error, 'Status transaksi lokal gagal diperbarui.'));
        this.offlineMessage.set(
          status === 'needs_review'
            ? `Transaksi offline ${entry.idempotencyKey.slice(0, 8)} perlu ditinjau: ${synced.errorMessage ?? 'data stok atau transaksi berubah'}. Buat transaksi baru setelah dikoreksi.`
            : status === 'failed'
            ? `Transaksi offline ${entry.idempotencyKey.slice(0, 8)} gagal diproses: ${synced.errorMessage ?? 'perlu diperiksa'}.`
            : status === 'queued'
              ? `Sinkronisasi ${entry.idempotencyKey.slice(0, 8)} belum berhasil; dapat dicoba lagi saat layanan pulih.`
            : `Transaksi offline ${entry.idempotencyKey.slice(0, 8)} terkirim; status pembayaran masih ${synced.status}.`,
        );
        const userId = this.auth.user()?.id;
        if (userId) void this.loadOfflineQueue(String(userId));
      },
      error: (error: unknown) => {
        this.syncingOfflineIds.delete(entry.id);
        void this.offlineStore.update(entry.id, {
          status: 'queued',
          error: apiErrorMessage(error, 'Belum berhasil disinkronkan'),
        }).catch((storageError: unknown) => this.handleError(storageError, 'Status antrean lokal gagal diperbarui.'));
        const userId = this.auth.user()?.id;
        if (userId) void this.loadOfflineQueue(String(userId));
      },
    });
  }

  private buildCheckoutRequest(): CheckoutRequest {
    const fulfillment = this.fulfillmentType();
    return {
      items: this.cart().map(({ product, quantity, serialNumbers, reservationId }) => ({
        productId: product.id,
        quantity,
        ...(product.trackingMode === 'serial_number' ? { serialNumbers } : {}),
        ...(reservationId ? { reservationId } : {}),
      })),
      warehouseId: this.selectedWarehouseId(),
      ...(this.cashierShift() ? { cashierShiftId: this.cashierShift()!.id } : {}),
      discount: { type: 'amount', value: String(this.discountAmount() ?? 0) },
      taxRate: String(this.taxRate()),
      amountPaid: ['gift_card', 'store_credit', 'on_account'].includes(this.paymentMethod()) ? '0' : String(this.paymentAmount() ?? 0),
      paymentMethod: this.paymentMethod(),
      ...(this.giftCardCode().trim() ? { giftCardCode: this.giftCardCode().trim().toUpperCase() } : {}),
      ...(this.storeCreditTender() > 0 ? { storeCreditAmount: String(this.storeCreditTender()) } : {}),
      ...(this.selectedCustomerId() ? { customerId: this.selectedCustomerId() } : {}),
      ...(this.couponCode().trim() ? { couponCode: this.couponCode().trim().toUpperCase() } : {}),
      loyaltyPoints: this.loyaltyPointsToRedeem(),
      channel: this.salesChannel(),
      fulfillment: fulfillment === 'counter'
        ? { type: 'counter' }
        : fulfillment === 'pickup'
          ? { type: 'pickup', pickupLocation: this.pickupLocation().trim() }
          : {
              type: 'delivery',
              recipientName: this.recipientName().trim(),
              address: this.deliveryAddress().trim(),
            },
    };
  }

  protected loadWorkspace(): void {
    this.loadingProducts.set(true);
    this.errorMessage.set('');
    this.productPage.set(1);
    this.products.set([]);
    this.productTotal.set(0);
    this.searchRequests.next({
      page: 1,
      search: this.searchTerm().trim(),
      append: false,
      warehouseId: this.selectedWarehouseId() || undefined,
    });

    if (this.auth.user()?.role === 'admin') {
      const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(
        new Date(),
      );
      this.api.getDailyReport(date).subscribe({
        next: (report) => this.dailyReport.set(report),
        error: (error: unknown) => {
          this.dailyReport.set(null);
          this.handleError(error, 'Laporan harian gagal dimuat.');
        },
      });
    }
  }

  protected setCategory(category: string): void {
    this.selectedCategory.set(category);
  }

  private loadNextProductPage(): void {
    if (this.loadingProducts() || !this.hasMoreProducts()) return;
    const page = this.productPage() + 1;
    this.productPage.set(page);
    this.loadingProducts.set(true);
    this.searchRequests.next({
      page,
      search: this.searchTerm().trim(),
      append: true,
      warehouseId: this.selectedWarehouseId() || undefined,
    });
  }

  protected loadCustomers(): void {
    this.loadingCustomers.set(true);
    this.customerRepository.getCustomers({ limit: 100 }).subscribe({
      next: (response) => {
        this.customers.set(response.data);
        if (!response.data.some((customer) => customer.id === this.selectedCustomerId())) {
          this.selectedCustomerId.set('');
        }
        this.loadingCustomers.set(false);
      },
      error: (error: unknown) => {
        this.loadingCustomers.set(false);
        this.handleError(error, 'Daftar customer gagal dimuat.');
      },
    });
  }

  protected onSearchInput(query: string): void {
    this.searchTerm.set(query);
    this.productPage.set(1);
    this.products.set([]);
    this.productTotal.set(0);
    this.selectedCategory.set('Semua');
    this.loadingProducts.set(true);
    this.searchRequests.next({
      page: 1,
      search: query.trim(),
      append: false,
      warehouseId: this.selectedWarehouseId() || undefined,
    });
  }

  protected setWarehouse(warehouseId: string): void {
    if (warehouseId === this.selectedWarehouseId()) return;
    if (this.cart().length) {
      this.errorMessage.set('Selesaikan atau kosongkan keranjang sebelum mengganti gudang.');
      return;
    }
    this.selectedWarehouseId.set(warehouseId);
    this.loadReservations(warehouseId);
    this.loadWorkspace();
    this.refreshPriceQuote();
  }

  protected setSalesChannel(channel: PosPriceRule['channel']): void {
    this.salesChannel.set(channel);
    this.refreshPriceQuote();
  }

  protected addToCart(product: Product): void {
    if (!this.canCreateSales() || product.stock < 1) return;
    this.successSale.set(null);
    this.cart.update((lines) => {
      const line = lines.find((entry) => entry.product.id === product.id);
      if (line) {
        if (line.quantity >= product.stock) return lines;
        return lines.map((entry) =>
          entry.product.id === product.id
            ? { ...entry, quantity: entry.quantity + 1, reservationId: undefined }
            : entry,
        );
      }
      return [...lines, { product, quantity: 1, serialInput: '', serialNumbers: [] }];
    });
    this.refreshPriceQuote();
  }

  protected changeQuantity(productId: string, delta: number): void {
    this.cart.update((lines) =>
      lines
        .map((line) =>
          line.product.id === productId
            ? {
                ...line,
                quantity: line.quantity + delta,
                reservationId: undefined,
                serialNumbers: delta < 0 ? line.serialNumbers.slice(0, line.quantity + delta) : line.serialNumbers,
                serialInput: delta < 0 ? line.serialNumbers.slice(0, line.quantity + delta).join(', ') : line.serialInput,
              }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
    this.refreshPriceQuote();
  }

  protected removeFromCart(productId: string): void {
    this.cart.update((lines) => lines.filter((line) => line.product.id !== productId));
    this.refreshPriceQuote();
  }

  protected setSelectedCustomer(customerId: string): void {
    this.selectedCustomerId.set(customerId);
    this.storeCreditAmount.set(null);
    this.refreshPriceQuote();
  }

  protected updateSerialNumbers(productId: string, value: string): void {
    const serialNumbers = value.split(/[,\n]/).map((serial) => serial.trim()).filter(Boolean);
    this.cart.update((lines) => lines.map((line) =>
      line.product.id === productId ? { ...line, serialInput: value, serialNumbers } : line,
    ));
  }

  protected matchingReservations(productId: string, quantity: number): PosInventoryReservation[] {
    return this.reservations().filter((reservation) =>
      reservation.productId === productId &&
      Number(reservation.quantity) === quantity &&
      reservation.status === 'reserved',
    );
  }

  protected setReservation(productId: string, reservationId: string): void {
    this.cart.update((lines) => lines.map((line) =>
      line.product.id === productId
        ? { ...line, reservationId: reservationId || undefined }
        : line,
    ));
  }

  protected createReservationForLine(line: CartLine): void {
    this.errorMessage.set('');
    this.inventoryApi.createPosReservation({
      productId: line.product.id,
      quantity: line.quantity,
      warehouseId: this.selectedWarehouseId(),
      ...(line.product.trackingMode === 'serial_number' ? { serialNumbers: line.serialNumbers } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (reservation) => {
        this.setReservation(line.product.id, reservation.id);
        this.loadReservations(this.selectedWarehouseId());
      },
      error: (error: unknown) => this.handleError(error, 'Reservasi stok gagal dibuat.'),
    });
  }

  private loadReservations(warehouseId: string): void {
    if (!warehouseId) {
      this.reservations.set([]);
      return;
    }
    this.inventoryApi.getMyPosReservations(warehouseId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reservations) => this.reservations.set(reservations),
        error: (error: unknown) => this.handleError(error, 'Reservasi POS gagal dimuat.'),
      });
  }

  protected checkout(): void {
    const paidAmount = ['gift_card', 'store_credit', 'on_account'].includes(this.paymentMethod()) ? 0 : (this.paymentAmount() ?? 0);
    if (!this.taxRateLoaded()) {
      this.errorMessage.set('Pengaturan pajak belum dimuat. Coba muat ulang halaman.');
      return;
    }
    if (this.loyaltyPointsToRedeem() > 0 && !this.loyaltyPolicyLoaded()) {
      this.errorMessage.set('Kebijakan loyalty belum dimuat. Coba muat ulang halaman.');
      return;
    }
    if (!this.cart().length) {
      this.errorMessage.set('Keranjang masih kosong.');
      return;
    }
    if (this.isOnline() && !this.priceQuoteLoaded()) {
      this.errorMessage.set('Tunggu hingga harga kanal/cabang selesai diperiksa sebelum menyelesaikan transaksi.');
      return;
    }
    if (!this.isOnline() && (this.paymentMethod() !== 'cash' || this.giftCardCode().trim() || this.storeCreditTender() > 0)) {
      this.errorMessage.set('Mode offline hanya mendukung pembayaran tunai; metode lainnya membutuhkan koneksi.');
      return;
    }
    if (this.giftCardCode().trim() && !this.giftCard()) {
      this.errorMessage.set('Periksa kode gift card sebelum menyelesaikan transaksi.');
      return;
    }
    if (!this.warehousesLoaded() || !this.selectedWarehouseId()) {
      this.errorMessage.set('Pilih gudang POS yang tersedia sebelum menyelesaikan transaksi.');
      return;
    }
    const missingSerialSelection = this.cart().find((line) =>
      line.product.trackingMode === 'serial_number' && line.serialNumbers.length !== line.quantity,
    );
    if (missingSerialSelection) {
      this.errorMessage.set(`Pilih ${missingSerialSelection.quantity} nomor seri untuk ${missingSerialSelection.product.name}.`);
      return;
    }
    const belowMinimum = this.cart().find((line) =>
      line.quantity < (this.minimumQuantities()[line.product.id] ?? 1),
    );
    if (belowMinimum) {
      this.errorMessage.set(`Jumlah minimum untuk ${belowMinimum.product.name} adalah ${this.minimumQuantities()[belowMinimum.product.id]}.`);
      return;
    }
    if (this.paymentMethod() === 'gift_card' && this.giftCardAmount() < this.totalWithTax()) {
      this.errorMessage.set('Saldo gift card tidak mencukupi untuk membayar seluruh transaksi.');
      return;
    }
    if (this.storeCreditTender() > 0 &&
        (this.isOnline() || !this.selectedCustomerId() ||
         this.storeCreditTender() > Number(this.selectedCustomer()?.storeCreditBalance ?? 0) ||
         this.storeCreditTender() > this.totalWithTax() - this.giftCardAmount())) {
      this.errorMessage.set('Store credit hanya tersedia untuk transaksi di toko. Pilih pelanggan dengan saldo cukup dan nominal tidak melebihi sisa tagihan.');
      return;
    }
    if (this.paymentMethod() === 'store_credit' &&
        Number(this.selectedCustomer()?.storeCreditBalance ?? 0) < this.totalWithTax()) {
      this.errorMessage.set('Saldo store credit pelanggan tidak mencukupi untuk membayar seluruh transaksi.');
      return;
    }
    if (this.paymentMethod() === 'on_account' &&
        (!this.selectedCustomerId() || Number(this.selectedCustomer()?.creditLimit ?? 0) <= 0)) {
      this.errorMessage.set('Pilih pelanggan dengan plafon kredit aktif untuk pembayaran tempo.');
      return;
    }
    if (this.paymentMethod() !== 'on_account' && paidAmount < this.remainingPayment()) {
      this.errorMessage.set('Jumlah pembayaran setelah gift card masih kurang.');
      return;
    }
    if (['qris', 'edc'].includes(this.paymentMethod()) &&
        Math.round(paidAmount * 100) !== Math.round(this.remainingPayment() * 100)) {
      this.errorMessage.set('Untuk QRIS atau EDC, jumlah yang dibayar harus sama persis dengan total transaksi.');
      return;
    }
    if (['qris', 'edc'].includes(this.paymentMethod()) && !this.paymentConfirmed()) {
      this.errorMessage.set('Konfirmasikan bahwa pembayaran QRIS atau EDC sudah berhasil sebelum melanjutkan.');
      return;
    }
    if (this.auth.user()?.role === 'salesman' && !this.selectedCustomerId()) {
      this.errorMessage.set('Pilih customer yang ditangani sebelum menyelesaikan penjualan.');
      return;
    }

    this.errorMessage.set('');
    this.submitting.set(true);
    const request = this.buildCheckoutRequest();
    const idempotencyKey = crypto.randomUUID();
    this.api
      .checkout(request, idempotencyKey)
      .subscribe({
        next: (sale) => {
          this.successSale.set(sale);
          this.voidReasonDraft.set('');
          this.voidRequestSubmitted.set(false);
          this.voidRequestMessage.set('');
          this.cart.set([]);
          this.refreshPriceQuote();
          this.paymentAmount.set(null);
          this.paymentMethod.set('cash');
          this.storeCreditAmount.set(null);
          this.paymentConfirmed.set(false);
          this.giftCardCode.set('');
          this.giftCard.set(null);
          this.discountAmount.set(null);
          this.couponCode.set('');
          this.loyaltyPointsToRedeem.set(0);
          this.fulfillmentType.set('counter');
          this.recipientName.set('');
          this.deliveryAddress.set('');
          this.pickupLocation.set('');
          this.submitting.set(false);
          this.loadWorkspace();
        },
        error: (error: unknown) => {
          const response = error instanceof HttpErrorResponse ? error : null;
          if (response?.status === 0 || !this.isOnline()) {
            const userId = this.auth.user()?.id;
            if (!userId) {
              this.handleError(error, 'Transaksi offline tidak dapat disimpan untuk pengguna ini.');
              return;
            }
            void this.offlineStore.enqueue(String(userId), idempotencyKey, request).then(async () => {
              await this.loadOfflineQueue(String(userId));
              this.cart.set([]);
              this.refreshPriceQuote();
              this.paymentAmount.set(null);
              this.submitting.set(false);
              this.offlineMessage.set('Transaksi disimpan di antrean lokal. Pembayaran belum dikonfirmasi; sinkronkan saat koneksi pulih.');
            }).catch(() => this.handleError(error, 'Penyimpanan antrean offline gagal.'));
            return;
          }
          this.handleError(error, 'Transaksi gagal diproses.');
        },
      });
  }

  protected requestSaleVoid(sale: Sale): void {
    const reason = this.voidReasonDraft().trim();
    if (sale.status !== 'done' || reason.length < 3) {
      this.errorMessage.set('Void hanya dapat diajukan untuk transaksi selesai; alasan minimal 3 karakter.');
      return;
    }
    this.voidRequestSaving.set(true);
    this.posOperationsApi.requestSaleVoid(sale.id, reason)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.voidRequestSaving.set(false);
          this.voidRequestSubmitted.set(true);
          this.voidRequestMessage.set('Pengajuan void tersimpan dan menunggu persetujuan admin.');
        },
        error: (error: unknown) => {
          this.voidRequestSaving.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Pengajuan void tidak dapat dibuat.'));
        },
      });
  }

  protected setPaymentMethod(method: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'gift_card' | 'store_credit' | 'on_account'): void {
    this.paymentMethod.set(method);
    this.paymentAmount.set(null);
    this.storeCreditAmount.set(null);
    this.paymentConfirmed.set(false);
    if (method === 'on_account' || method === 'store_credit') {
      this.giftCardCode.set('');
      this.giftCard.set(null);
    }
  }

  protected setGiftCardCode(code: string): void {
    this.giftCardCode.set(code.toUpperCase());
    this.giftCard.set(null);
    this.paymentAmount.set(null);
  }

  protected lookupGiftCard(): void {
    const code = this.giftCardCode().trim().toUpperCase();
    if (!code) {
      this.errorMessage.set('Masukkan kode gift card terlebih dahulu.');
      return;
    }
    this.giftCardLoading.set(true);
    this.errorMessage.set('');
    this.posOperationsApi.lookupGiftCard(code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (card) => {
        this.giftCard.set(card);
        this.giftCardLoading.set(false);
        this.paymentAmount.set(Math.max(0, this.totalWithTax() - Math.min(Number(card.balance), this.totalWithTax())));
      },
      error: (error: unknown) => {
        this.giftCard.set(null);
        this.giftCardLoading.set(false);
        this.handleError(error, 'Gift card tidak dapat diperiksa.');
      },
    });
  }

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toLocaleUpperCase('id-ID');
  }

  protected productImage(path: string | null | undefined): string | null {
    if (!path) return null;
    return path.startsWith('http') ? path : path.startsWith('/') ? path : `/${path}`;
  }

  protected unitPrice(product: Product): number {
    return this.currentPrices()[product.id] ?? Number(product.salePrice);
  }

  protected trackProduct(_index: number, product: Product): string {
    return product.id;
  }

  private handleError(error: unknown, fallback: string): void {
    const response = error instanceof HttpErrorResponse ? error : null;
    this.errorMessage.set(response?.status === 0 ? fallback : apiErrorMessage(error, fallback));
    this.submitting.set(false);
    this.loadingProducts.set(false);
  }

  private refreshPriceQuote(): void {
    const productIds = this.cart().map((line) => line.product.id);
    if (!productIds.length) {
      this.currentPrices.set({});
      this.minimumQuantities.set({});
      this.priceQuoteLoaded.set(true);
      this.priceQuoteLoading.set(false);
      return;
    }
    if (!this.isOnline()) {
      this.currentPrices.set({});
      this.minimumQuantities.set({});
      this.priceQuoteLoaded.set(false);
      this.priceQuoteLoading.set(false);
      return;
    }
    this.priceQuoteLoaded.set(false);
    this.priceQuoteLoading.set(true);
    this.priceQuoteRequests.next({
      productIds,
      warehouseId: this.selectedWarehouseId() || undefined,
      channel: this.salesChannel(),
      customerId: this.selectedCustomerId() || undefined,
    });
  }
}

interface CartLine {
  product: Product;
  quantity: number;
  serialInput: string;
  serialNumbers: string[];
  reservationId?: string;
}
