import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { CdkFixedSizeVirtualScroll, CdkVirtualForOf, CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, firstValueFrom, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingApiService } from '../../../../core/data-access/accounting-api.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { PosOperationsApiService } from '../../../../core/data-access/pos-operations-api.service';
import {
  OfflineCheckoutStore,
  LocalOfflineCheckout,
  ParkedCart,
  RecoverableCashierDraft,
} from '../../../../core/data-access/offline-checkout-store.service';
import { AppNavigation } from '../../../../shared/navigation/app-navigation';
import { CUSTOMER_REPOSITORY } from '../../../admin/application/customer-repository.token';
import { POS_REPOSITORY } from '../../application/pos-repository.token';
import { UiControl } from '../../../../shared/ui/control/ui-control';
import { User } from '../../../../shared/models/identity.models';
import { PageResponse } from '../../../../shared/models/pagination.models';
import { CheckoutRequest, Product, Sale, SplitBillCheckoutRequest } from '../../../../shared/models/pos.models';
import { Customer } from '../../../admin/domain/models/customer.models';
import { InventoryWarehouse, PosInventoryReservation } from '../../../admin/domain/models/inventory.models';
import { UiAlert } from '../../../../shared/ui/alert/ui-alert';
import { UiBadge } from '../../../../shared/ui/badge/ui-badge';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiButtonDirective } from '../../../../shared/ui/button/ui-button.directive';
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import {
  CashierShift,
  PosShiftNote,
  PosBusinessPolicy,
  PosGiftCard,
  PosPriceRule,
  PosPromotion,
  PosRegister,
} from '../../../../shared/models/pos-operations.models';

interface CartAuditEntry {
  id: string;
  action: 'scan' | 'add' | 'quantity' | 'remove' | 'undo';
  productId: string;
  product: Product;
  productName: string;
  beforeQuantity: number;
  afterQuantity: number;
  beforeLine?: CartLine;
  undone?: boolean;
  createdAt: string;
}

type SplitTenderMethod = 'cash' | 'qris' | 'edc';
interface SplitTenderDraft { method: SplitTenderMethod; amount: number | null; }
const defaultSplitTenders = (): SplitTenderDraft[] => [
  { method: 'cash', amount: null },
  { method: 'qris', amount: null },
];
const MAX_POS_LINE_QUANTITY = 9999;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppNavigation,
    CdkFixedSizeVirtualScroll,
    CdkVirtualForOf,
    CdkVirtualScrollViewport,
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
    cursor?: string;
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
  private productViewportObserver: ResizeObserver | null = null;
  private productViewportRef: CdkVirtualScrollViewport | null = null;
  private readonly syncingOfflineIds = new Set<string>();
  protected readonly canCreateSales = computed(() =>
    ['admin', 'cashier', 'kasir', 'salesman'].includes(this.auth.user()?.role ?? ''),
  );

  protected readonly products = signal<Product[]>([]);
  protected readonly customers = signal<Customer[]>([]);
  protected readonly selectedCustomerId = signal('');
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly reservations = signal<PosInventoryReservation[]>([]);
  protected readonly reservationNotice = signal('');
  protected readonly selectedWarehouseId = signal('');
  protected readonly registers = signal<PosRegister[]>([]);
  protected readonly selectedRegisterId = signal('');
  protected readonly checkoutProfile = signal('general');
  protected readonly favoriteProductIds = signal<string[]>([]);
  protected readonly favoriteCategoryIds = signal<string[]>([]);
  protected readonly cashierShift = signal<CashierShift | null>(null);
  protected readonly pendingSaleHandoffs = signal<import('../../../../core/data-access/pos-operations-api.service').PendingSaleHandoff[]>([]);
  protected readonly handoffDecisionId = signal('');
  protected readonly shiftNotes = signal<PosShiftNote[]>([]);
  protected readonly shiftNoteDraft = signal('');
  protected readonly shiftNoteSaving = signal(false);
  protected readonly loyaltyPolicy = signal<PosBusinessPolicy | null>(null);
  protected readonly openingFloat = signal<number | null>(null);
  protected readonly cashDenominationValues = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100];
  protected readonly cashDenominations = signal<Record<number, number>>({});
  protected readonly denominationCashTotal = computed(() =>
    this.cashDenominationValues.reduce(
      (total, denomination) => total + denomination * (this.cashDenominations()[denomination] ?? 0),
      0,
    ),
  );
  protected readonly validOpeningFloat = computed(() => {
    const openingFloat = this.openingFloat();
    return openingFloat !== null && Number.isFinite(openingFloat) && openingFloat >= 0;
  });
  protected readonly activePromotions = signal<PosPromotion[]>([]);
  protected readonly couponCode = signal('');
  protected readonly loyaltyPointsToRedeem = signal(0);
  protected readonly salesChannel = signal<'in_store' | 'online' | 'phone' | 'marketplace'>('in_store');
  protected readonly fulfillmentType = signal<'counter' | 'pickup' | 'delivery'>('counter');
  protected readonly giftReceipt = signal(false);
  protected readonly businessInvoiceEnabled = signal(false);
  protected readonly businessInvoiceCompany = signal('');
  protected readonly businessInvoiceTaxId = signal('');
  protected readonly businessInvoiceAddress = signal('');
  protected readonly recipientName = signal('');
  protected readonly deliveryAddress = signal('');
  protected readonly pickupLocation = signal('');
  protected readonly offlineQueue = signal<LocalOfflineCheckout[]>([]);
  protected readonly transactionSearchQuery = signal('');
  protected readonly transactionSearchResults = signal<Sale[]>([]);
  protected readonly transactionSearchSelected = signal<Sale | null>(null);
  protected readonly transactionSearchError = signal('');
  protected readonly transactionSearchLoading = signal(false);
  protected readonly receiptResendMessage = signal('');
  protected readonly receiptResendLoading = signal(false);
  protected readonly parkedCarts = signal<ParkedCart[]>([]);
  protected readonly recoverableCashierDraft = signal<RecoverableCashierDraft | null>(null);
  protected readonly parkedCartName = signal('');
  protected readonly parkingCart = signal(false);
  protected readonly resumingCartId = signal('');
  protected readonly trainingMode = signal(false);
  protected readonly trainingMessage = signal('');
  protected readonly offlineMessage = signal('');
  protected readonly isOnline = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  protected readonly shiftReconciliation = signal<CashierShift | null>(null);
  protected readonly warehousesLoaded = signal(false);
  protected readonly productCursor = signal<string | null>(null);
  protected readonly productsHaveMore = signal(true);
  protected readonly productPageSize = 30;
  protected readonly productRowSize = 248;
  protected readonly productColumnCount = signal(2);
  protected readonly cart = signal<CartLine[]>([]);
  protected readonly currentPrices = signal<Record<string, number>>({});
  protected readonly priceRuleIds = signal<Record<string, string>>({});
  protected readonly minimumQuantities = signal<Record<string, number>>({});
  protected readonly priceQuoteLoading = signal(false);
  protected readonly priceQuoteLoaded = signal(true);
  protected readonly searchTerm = signal('');
  protected readonly scanInput = signal('');
  protected readonly cartAudit = signal<CartAuditEntry[]>([]);
  protected readonly cartNotice = signal('');
  protected readonly largeText = signal(false);
  protected readonly highContrast = signal(false);
  protected readonly selectedCategory = signal('Semua');
  protected readonly paymentAmount = signal<number | null>(null);
  protected readonly paymentMethod = signal<'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'gift_card' | 'store_credit' | 'on_account' | 'mixed'>('cash');
  protected readonly splitTenders = signal<SplitTenderDraft[]>(defaultSplitTenders());
  protected readonly splitTenderTotal = computed(() => Math.round(
    this.splitTenders().reduce((sum, tender) => sum + (tender.amount ?? 0), 0) * 100,
  ) / 100);
  protected readonly splitNeedsConfirmation = computed(() =>
    this.splitTenders().some((tender) => tender.method === 'qris' || tender.method === 'edc'),
  );
  protected readonly paymentConfirmed = signal(false);
  protected readonly splitBillEnabled = signal(false);
  protected readonly splitBillAssignment = signal<Record<string, 1 | 2>>({});
  protected readonly giftCardCode = signal('');
  protected readonly giftCard = signal<PosGiftCard | null>(null);
  protected readonly giftCardLoading = signal(false);
  protected readonly storeCreditAmount = signal<number | null>(null);
  protected readonly discountAmount = signal<number | null>(null);
  protected readonly taxRate = signal(0);
  protected readonly tipAmount = signal<number | null>(null);
  protected readonly taxRateLoaded = signal(false);
  protected readonly loyaltyPolicyLoaded = signal(false);
  protected readonly loadingProducts = signal(false);
  protected readonly loadingCustomers = signal(false);
  protected readonly apiConnected = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successSale = signal<Sale | null>(null);
  protected readonly splitBillReceipts = signal<Sale[]>([]);
  protected readonly voidReasonDraft = signal('');
  protected readonly voidRequestSaving = signal(false);
  protected readonly voidRequestSubmitted = signal(false);
  protected readonly voidRequestMessage = signal('');
  protected readonly dailyReport = signal<{ transactions: number; grossTotal: number } | null>(
    null,
  );
  protected readonly categories = computed(() => [
    'Semua',
    ...[...new Set(this.products().map((product) => product.category).filter(Boolean))]
      .sort((left, right) => Number(this.isFavoriteCategory(right)) - Number(this.isFavoriteCategory(left))),
  ]);
  protected readonly filteredProducts = computed(() => {
    const category = this.selectedCategory();
    const favorites: Product[] = [];
    const regular: Product[] = [];
    for (const product of this.products()) {
      if (!product.active || (category !== 'Semua' && product.category !== category)) continue;
      (this.isFavoriteProduct(product.id) ? favorites : regular).push(product);
    }
    return [...favorites, ...regular];
  });
  protected readonly productRows = computed(() => {
    const products = this.filteredProducts();
    const columns = this.productColumnCount();
    return Array.from({ length: Math.ceil(products.length / columns) }, (_, index) =>
      products.slice(index * columns, (index + 1) * columns),
    );
  });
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
  protected readonly totalWithTax = computed(() => this.total() + this.taxAmount() + Math.max(0, this.tipAmount() ?? 0));
  protected readonly splitBillTotals = computed(() => [1, 2].map((bill) => {
    const subtotal = this.cart().reduce((sum, line) => sum +
      ((this.splitBillAssignment()[line.product.id] ?? 1) === bill
        ? this.unitPrice(line.product) * line.quantity : 0), 0);
    const taxableCents = Math.round(subtotal * 100);
    const rateBasisPoints = Math.round(this.taxRate() * 100);
    return (taxableCents + Math.round(taxableCents * rateBasisPoints / 10000)) / 100;
  }));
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
  protected priceExplanation(productId: string): string {
    const ruleId = this.priceRuleIds()[productId];
    return ruleId ? `Aturan harga aktif (${ruleId.slice(0, 8)}); harga divalidasi ulang saat checkout.` : 'Harga dasar produk; harga divalidasi ulang saat checkout.';
  }

  protected promotionExplanation(productId: string): string {
    const promotions = this.selectedFixedPricePromotions().filter((promotion) => promotion.productId === productId);
    if (promotions.length) return promotions.map((promotion) => promotion.name).join(', ');
    if (this.selectedBundlePromotion()) return this.selectedBundlePromotion()!.name;
    if (this.selectedCouponPromotion()) return this.selectedCouponPromotion()!.name;
    return 'Tidak ada promosi yang dipilih';
  }
  private cashierDraftGeneration = 0;
  private readonly lastScanAt = new Map<string, number>();
  private readonly persistCashierDraftEffect = effect((onCleanup) => {
    const userId = this.auth.user()?.id;
    const lines = this.cart();
    if (!userId || !lines.length || this.trainingMode() || this.submitting()) return;

    const draft: Omit<RecoverableCashierDraft, 'userId' | 'savedAt' | 'expiresAt'> = {
      items: lines.map((line) => ({
        product: {
          id: line.product.id,
          name: line.product.name,
          sku: line.product.sku,
          barcode: line.product.barcode,
          category: line.product.category,
          salePrice: line.product.salePrice,
          stock: line.product.stock,
          trackingMode: line.product.trackingMode,
          minStock: line.product.minStock,
          unit: line.product.unit,
          active: line.product.active,
        },
        quantity: line.quantity,
        serialNumbers: [...line.serialNumbers],
        ...(line.note ? { note: line.note } : {}),
      })),
      warehouseId: this.selectedWarehouseId(),
      customerId: this.selectedCustomerId(),
      discountAmount: this.discountAmount(),
      tipAmount: this.tipAmount(),
      couponCode: this.couponCode(),
      loyaltyPoints: this.loyaltyPointsToRedeem(),
      channel: this.salesChannel(),
      fulfillmentType: this.fulfillmentType(),
    };
    const generation = this.cashierDraftGeneration;
    const timeout = setTimeout(() => {
      if (generation !== this.cashierDraftGeneration) return;
      void this.offlineStore.saveCashierDraft(String(userId), draft).catch((error: unknown) => {
        this.handleError(error, 'Draft kasir gagal disimpan untuk pemulihan otomatis.');
      });
    }, 350);
    onCleanup(() => clearTimeout(timeout));
  });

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

  @ViewChild('productViewport')
  set productViewport(viewport: CdkVirtualScrollViewport | undefined) {
    this.productViewportRef = viewport ?? null;
    this.productViewportObserver?.disconnect();
    this.productViewportObserver = null;
    if (!viewport || typeof ResizeObserver === 'undefined') return;
    const element = viewport.elementRef.nativeElement;
    const updateColumns = () => {
      const width = element.clientWidth;
      this.productColumnCount.set(width >= 720 ? 4 : width >= 480 ? 3 : 2);
    };
    updateColumns();
    this.productViewportObserver = new ResizeObserver(updateColumns);
    this.productViewportObserver.observe(element);
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.productViewportObserver?.disconnect());
    this.destroyRef.onDestroy(() => this.persistCashierDraftEffect.destroy());
    this.searchRequests
      .pipe(
        debounceTime(250),
        switchMap((query) =>
          this.api.getProductCursorPage({
            cursor: query.cursor,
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
            this.priceRuleIds.set(Object.fromEntries(
              result.quotes.filter((quote) => quote.priceRuleId).map((quote) => [quote.productId, quote.priceRuleId]),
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
          this.productCursor.set(response.pagination.nextCursor);
          this.productsHaveMore.set(response.pagination.hasMore);
          this.apiConnected.set(true);
          this.loadingProducts.set(false);
          if (!this.categories().includes(this.selectedCategory()))
            this.selectedCategory.set('Semua');
        },
      });
    if (this.auth.user()) {
      this.loadAccessibilityPreferences(String(this.auth.user()!.id));
      if (this.canCreateSales()) this.loadRegisters();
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
    if (userId) {
      void this.loadOfflineQueue(String(userId));
      void this.loadParkedCarts(String(userId));
      void this.loadRecoverableCashierDraft(String(userId));
    }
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
    const userId = this.auth.user()?.id;
    if (userId) void this.removeCashierDraft(String(userId));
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
    this.shiftNotes.set([]);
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
        this.loadShiftNotes(shift.id);
        this.openingFloat.set(null);
        this.offlineMessage.set('Shift kasir berhasil dibuka.');
      },
      error: (error: unknown) => this.handleError(error, 'Shift kasir gagal dibuka.'),
    });
  }

  protected closeCashierShift(): void {
    const shift = this.cashierShift();
    const countedCash = this.denominationCashTotal();
    if (!shift) {
      this.errorMessage.set('Masukkan hasil hitung kas sebelum menutup shift.');
      return;
    }
    if (!window.confirm('Tutup shift kasir dan kirim hitung kas ini untuk rekonsiliasi?')) return;
    const pending = this.offlineQueue().some((entry) =>
      entry.sale.cashierShiftId === shift.id &&
      (entry.status === 'queued' || entry.status === 'needs_review'),
    );
    if (pending) {
      this.errorMessage.set('Sinkronkan transaksi offline pada shift ini sebelum rekonsiliasi kas.');
      return;
    }
    const cashDenominations = this.cashDenominationValues.map((denomination) => ({
      denomination,
      count: this.cashDenominations()[denomination] ?? 0,
    }));
    this.posOperationsApi.closeShift(shift.id, {
      countedCash: String(countedCash),
      cashDenominations,
    })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (closed) => {
          this.shiftReconciliation.set(closed);
          this.cashierShift.set(null);
          this.shiftNotes.set([]);
          this.cashDenominations.set({});
          this.offlineMessage.set(`Rekonsiliasi selesai. Selisih kas: ${this.formatMoney(closed.cashDifference ?? 0)}.`);
        },
        error: (error: unknown) => this.handleError(error, 'Shift kasir gagal ditutup.'),
      });
  }

  protected setCashDenomination(denomination: number, value: string | number | null): void {
    const count = value === null || value === '' ? 0 : Number(value);
    if (!Number.isInteger(count) || count < 0) return;
    this.cashDenominations.update((denominations) => ({ ...denominations, [denomination]: count }));
  }

  protected createShiftNote(): void {
    const shift = this.cashierShift();
    const note = this.shiftNoteDraft().trim();
    if (!shift || !note) return;
    this.shiftNoteSaving.set(true);
    this.posOperationsApi.createShiftNote(shift.id, note).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.shiftNoteDraft.set('');
        this.shiftNoteSaving.set(false);
        this.loadShiftNotes(shift.id);
      },
      error: (error: unknown) => {
        this.shiftNoteSaving.set(false);
        this.handleError(error, 'Catatan shift gagal disimpan.');
      },
    });
  }

  protected decidePendingSaleHandoff(handoffId: string, decision: 'accepted' | 'rejected'): void {
    if (this.handoffDecisionId()) return;
    this.handoffDecisionId.set(handoffId);
    this.posOperationsApi.decideSaleHandoff(handoffId, decision).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.handoffDecisionId.set('');
        this.loadPendingSaleHandoffs();
        this.errorMessage.set('');
      },
      error: (error: unknown) => {
        this.handoffDecisionId.set('');
        this.handleError(error, 'Permintaan pemindahan transaksi gagal diproses.');
        this.loadPendingSaleHandoffs();
      },
    });
  }

  protected syncQueuedSale(entry: LocalOfflineCheckout): void {
    this.syncOneOfflineSale(entry);
  }

  protected recoverOfflineSale(entry: LocalOfflineCheckout): void {
    const productsById = new Map((entry.productSnapshots ?? []).map((product) => [product.id, product]));
    const missingProduct = entry.sale.items.find((item) => !productsById.has(item.productId));
    if (missingProduct) {
      this.errorMessage.set('Snapshot produk transaksi ini tidak tersedia. Cari dan tambahkan kembali produk secara manual.');
      return;
    }

    this.cart.set(entry.sale.items.map((item) => {
      const product = productsById.get(item.productId)!;
      return {
        product,
        quantity: item.quantity,
        unitFactor: 1,
        serialInput: item.serialNumbers?.join(', ') ?? '',
        serialNumbers: item.serialNumbers ?? [],
        note: item.note,
      };
    }));
    this.selectedWarehouseId.set(entry.sale.warehouseId ?? '');
    this.selectedCustomerId.set(entry.sale.customerId ?? '');
    this.discountAmount.set(0);
    this.tipAmount.set(null);
    this.couponCode.set('');
    this.loyaltyPointsToRedeem.set(0);
    this.paymentAmount.set(null);
    this.paymentMethod.set('cash');
    this.paymentConfirmed.set(false);
    this.giftCardCode.set('');
    this.giftCard.set(null);
    this.storeCreditAmount.set(null);
    this.fulfillmentType.set(entry.sale.fulfillment?.type ?? 'counter');
    this.salesChannel.set(entry.sale.channel ?? 'in_store');
    this.errorMessage.set('');
    this.offlineMessage.set('Keranjang dipulihkan sebagai draft. Harga, stok, diskon, dan pembayaran harus dikonfirmasi ulang sebelum checkout.');
    this.refreshPriceQuote();
  }

  private loadCurrentShift(): void {
    this.posOperationsApi.getCurrentShift().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (shift) => {
        this.cashierShift.set(shift);
        if (shift) this.loadShiftNotes(shift.id);
        this.loadPendingSaleHandoffs();
      },
      error: (error: unknown) => this.handleError(error, 'Shift kasir gagal dimuat.'),
    });
  }

  private loadPendingSaleHandoffs(): void {
    if (!['cashier', 'kasir'].includes(this.auth.user()?.role ?? '')) {
      this.pendingSaleHandoffs.set([]);
      return;
    }
    this.posOperationsApi.getPendingSaleHandoffs().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (handoffs) => this.pendingSaleHandoffs.set(handoffs),
      error: (error: unknown) => this.handleError(error, 'Permintaan pemindahan transaksi gagal dimuat.'),
    });
  }

  private loadShiftNotes(shiftId: string): void {
    this.posOperationsApi.getShiftNotes(shiftId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (notes) => this.shiftNotes.set(notes),
      error: (error: unknown) => this.handleError(error, 'Catatan shift gagal dimuat.'),
    });
  }

  private loadRegisters(): void {
    this.posOperationsApi.listRegisters().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (registers) => {
        this.registers.set(registers.filter((register) => register.active));
        if (!registers.length) return;
        const userId = this.auth.user()?.id;
        const savedId = userId ? localStorage.getItem(`pos-register:${userId}`) : null;
        const register = registers.find((item) => item.id === savedId) ?? registers[0];
        this.selectedRegisterId.set(register.id);
        if (userId) localStorage.setItem(`pos-register:${userId}`, register.id);
        this.loadRegisterPreferences(register.id);
      },
      error: (error: unknown) => this.handleError(error, 'Daftar register gagal dimuat. Periksa koneksi dan penerapan migrasi POS register.'),
    });
  }

  private loadRegisterPreferences(registerId: string): void {
    this.posOperationsApi.getRegisterPreferences(registerId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ preferences }) => {
        const profile = preferences['checkoutProfile'];
        this.checkoutProfile.set(typeof profile === 'string' ? profile : 'general');
      },
      error: (error: unknown) => this.handleError(error, 'Profil checkout register gagal dimuat.'),
    });
    this.posOperationsApi.getRegisterFavorites(registerId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (favorites) => {
        this.favoriteProductIds.set(favorites.productIds);
        this.favoriteCategoryIds.set(favorites.categoryIds);
      },
      error: (error: unknown) => this.handleError(error, 'Favorit kasir untuk register gagal dimuat.'),
    });
  }

  private saveRegisterPreferences(patch: Record<string, unknown>): void {
    const registerId = this.selectedRegisterId();
    if (!registerId) {
      this.cartNotice.set('Pilih register fisik sebelum menyimpan profil checkout.');
      return;
    }
    this.posOperationsApi.getRegisterPreferences(registerId).pipe(
      switchMap(({ preferences }) => this.posOperationsApi.updateRegisterPreferences(registerId, {
        ...preferences,
        ...patch,
      })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      error: (error: unknown) => this.handleError(error, 'Preferensi checkout register gagal disimpan.'),
    });
  }

  private saveRegisterFavorites(productIds: string[], categoryIds: string[]): void {
    const registerId = this.selectedRegisterId();
    if (!registerId) {
      this.cartNotice.set('Pilih register fisik sebelum mengatur favorit.');
      return;
    }
    this.posOperationsApi.updateRegisterFavorites(registerId, { productIds, categoryIds })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (favorites) => {
          this.favoriteProductIds.set(favorites.productIds);
          this.favoriteCategoryIds.set(favorites.categoryIds);
          this.cartNotice.set('Favorit kasir tersimpan untuk register ini.');
        },
        error: (error: unknown) => this.handleError(error, 'Favorit kasir gagal disimpan.'),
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
      items: this.cart().map((line) => ({
        productId: line.product.id,
        quantity: line.quantity,
        ...(line.product.trackingMode === 'serial_number' ? { serialNumbers: line.serialNumbers } : {}),
        ...(line.reservationId ? { reservationId: line.reservationId } : {}),
        ...((line.note?.trim() || line.unitFactor > 1) ? {
          note: [line.note?.trim(), line.unitFactor > 1 ? `${this.displayCartQuantity(line)} ${this.cartUnitName(line)} (${line.quantity} ${line.product.unit})` : ''].filter(Boolean).join(' · '),
        } : {}),
      })),
      warehouseId: this.selectedWarehouseId(),
      ...(this.cashierShift() ? { cashierShiftId: this.cashierShift()!.id } : {}),
      discount: { type: 'amount', value: String(this.discountAmount() ?? 0) },
      taxRate: String(this.taxRate()),
      tipAmount: String(Math.max(0, this.tipAmount() ?? 0)),
      amountPaid: this.paymentMethod() === 'mixed'
        ? String(this.splitTenderTotal())
        : ['gift_card', 'store_credit', 'on_account'].includes(this.paymentMethod()) ? '0' : String(this.paymentAmount() ?? 0),
      paymentMethod: this.paymentMethod(),
      ...(this.paymentMethod() === 'mixed' ? {
        paymentTenders: this.splitTenders().map((tender) => ({
          method: tender.method,
          amount: String(tender.amount ?? 0),
        })),
      } : {}),
      ...(this.giftCardCode().trim() ? { giftCardCode: this.giftCardCode().trim().toUpperCase() } : {}),
      ...(this.storeCreditTender() > 0 ? { storeCreditAmount: String(this.storeCreditTender()) } : {}),
      ...(this.selectedCustomerId() ? { customerId: this.selectedCustomerId() } : {}),
      ...(this.couponCode().trim() ? { couponCode: this.couponCode().trim().toUpperCase() } : {}),
      loyaltyPoints: this.loyaltyPointsToRedeem(),
      giftReceipt: this.giftReceipt(),
      ...(this.businessInvoiceEnabled() ? {
        businessInvoice: {
          companyName: this.businessInvoiceCompany().trim(),
          taxId: this.businessInvoiceTaxId().trim(),
          billingAddress: this.businessInvoiceAddress().trim(),
        },
      } : {}),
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

  protected setSplitBillEnabled(enabled: boolean): void {
    this.splitBillEnabled.set(enabled);
    if (enabled) {
      this.tipAmount.set(null);
      this.paymentMethod.set('cash');
      this.paymentAmount.set(null);
      this.giftCardCode.set('');
      this.giftCard.set(null);
      this.storeCreditAmount.set(null);
      this.splitBillAssignment.set(Object.fromEntries(this.cart().map((line) => [line.product.id, 1])));
    }
  }

  protected assignSplitBill(productId: string, bill: number): void {
    this.splitBillAssignment.update((current) => ({ ...current, [productId]: bill === 2 ? 2 : 1 }));
  }

  private buildSplitBillRequest(): SplitBillCheckoutRequest {
    const checkout = this.buildCheckoutRequest();
    return {
      warehouseId: this.selectedWarehouseId(),
      ...(this.cashierShift() ? { cashierShiftId: this.cashierShift()!.id } : {}),
      taxRate: String(this.taxRate()),
      bills: ([1, 2] as const).map((bill, index) => ({
        label: `Tagihan ${index + 1}`,
        ...(this.selectedCustomerId() ? { customerId: this.selectedCustomerId() } : {}),
        items: checkout.items.filter((item) => (this.splitBillAssignment()[item.productId] ?? 1) === bill),
        paymentMethod: 'cash' as const,
        amountPaid: this.splitBillTotals()[index].toFixed(2),
      })),
    };
  }

  protected loadWorkspace(): void {
    this.loadingProducts.set(true);
    this.errorMessage.set('');
    this.productCursor.set(null);
    this.productsHaveMore.set(true);
    this.productViewportRef?.scrollToOffset(0);
    this.products.set([]);
    this.searchRequests.next({
      cursor: undefined,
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
    if (this.loadingProducts() || !this.productsHaveMore()) return;
    this.loadingProducts.set(true);
    this.searchRequests.next({
      cursor: this.productCursor() ?? undefined,
      search: this.searchTerm().trim(),
      append: true,
      warehouseId: this.selectedWarehouseId() || undefined,
    });
  }

  protected onProductListScroll(rowIndex: number): void {
    if (this.productRows().length && rowIndex >= this.productRows().length - 3) {
      this.loadNextProductPage();
    }
  }

  protected trackProductRow(index: number, row: Product[]): string {
    return row[0]?.id ?? String(index);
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
    this.productCursor.set(null);
    this.productsHaveMore.set(true);
    this.productViewportRef?.scrollToOffset(0);
    this.products.set([]);
    this.selectedCategory.set('Semua');
    this.loadingProducts.set(true);
    this.searchRequests.next({
      cursor: undefined,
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

  protected setRegister(registerId: string): void {
    if (!this.registers().some((register) => register.id === registerId)) return;
    this.selectedRegisterId.set(registerId);
    const userId = this.auth.user()?.id;
    if (userId) localStorage.setItem(`pos-register:${userId}`, registerId);
    this.loadRegisterPreferences(registerId);
  }

  protected setCheckoutProfile(profile: string): void {
    this.checkoutProfile.set(profile);
    this.saveRegisterPreferences({ checkoutProfile: profile });
  }

  protected isFavoriteProduct(productId: string): boolean {
    return this.favoriteProductIds().includes(productId);
  }

  protected toggleFavoriteProduct(productId: string): void {
    const next = this.isFavoriteProduct(productId)
      ? this.favoriteProductIds().filter((id) => id !== productId)
      : [...this.favoriteProductIds(), productId];
    this.saveRegisterFavorites(next, this.favoriteCategoryIds());
  }

  protected isFavoriteCategory(categoryName: string): boolean {
    const categoryId = this.products().find((product) => product.category === categoryName)?.categoryId;
    return Boolean(categoryId && this.favoriteCategoryIds().includes(categoryId));
  }

  protected toggleFavoriteCategory(): void {
    const categoryId = this.products().find((product) => product.category === this.selectedCategory())?.categoryId;
    if (!categoryId) {
      this.cartNotice.set('Kategori ini belum memiliki ID kategori yang dapat disimpan sebagai favorit.');
      return;
    }
    const next = this.isFavoriteCategory(this.selectedCategory())
      ? this.favoriteCategoryIds().filter((id) => id !== categoryId)
      : [...this.favoriteCategoryIds(), categoryId];
    this.saveRegisterFavorites(this.favoriteProductIds(), next);
  }

  protected addToCart(product: Product, source: 'manual' | 'scan' = 'manual'): void {
    if (!this.canCreateSales() || product.stock < 1) return;
    if (source === 'scan') {
      const now = Date.now();
      const previousScan = this.lastScanAt.get(product.id) ?? 0;
      if (now - previousScan < 1500 && !window.confirm(`${product.name} baru saja dipindai. Tambahkan lagi?`)) {
        return;
      }
      this.lastScanAt.set(product.id, now);
      if (this.selectedCategory() !== 'Semua' && product.category !== this.selectedCategory() &&
          !window.confirm(`${product.name} berada di kategori ${product.category || 'Umum'}, bukan ${this.selectedCategory()}. Tetap tambahkan?`)) {
        return;
      }
    }
    this.successSale.set(null);
    const previousLine = this.cart().find((entry) => entry.product.id === product.id);
    const beforeQuantity = previousLine?.quantity ?? 0;
    this.cart.update((lines) => {
      const line = lines.find((entry) => entry.product.id === product.id);
      if (line) {
        if (line.quantity >= product.stock || line.quantity / line.unitFactor >= this.maxCartQuantity(product.stock, line.unitFactor)) {
          this.cartNotice.set(`Stok tersedia untuk ${product.name}: ${product.stock}.`);
          return lines;
        }
        return lines.map((entry) =>
          entry.product.id === product.id
            ? { ...entry, quantity: entry.quantity + entry.unitFactor, reservationId: undefined }
            : entry,
        );
      }
      return [...lines, { product, quantity: 1, unitFactor: 1, serialInput: '', serialNumbers: [] }];
    });
    const afterQuantity = this.cart().find((entry) => entry.product.id === product.id)?.quantity ?? 0;
    if (afterQuantity !== beforeQuantity) {
      this.recordCartAudit({
        action: source === 'scan' ? 'scan' : 'add',
        product,
        beforeQuantity,
        afterQuantity,
        beforeLine: previousLine,
      });
      this.cartNotice.set('');
    }
    this.refreshPriceQuote();
  }

  protected changeQuantity(productId: string, delta: number): void {
    const beforeLine = this.cart().find((line) => line.product.id === productId);
    if (!beforeLine) return;
    const maximumBaseQuantity = this.maxCartQuantity(beforeLine.product.stock, beforeLine.unitFactor) * beforeLine.unitFactor;
    const nextQuantity = Math.max(0, Math.min(maximumBaseQuantity, beforeLine.quantity + delta * beforeLine.unitFactor));
    if (nextQuantity === beforeLine.quantity) return;
    this.cart.update((lines) =>
      lines
        .map((line) =>
          line.product.id === productId
            ? {
                ...line,
                quantity: nextQuantity,
                reservationId: undefined,
                serialNumbers: nextQuantity < line.quantity ? line.serialNumbers.slice(0, nextQuantity) : line.serialNumbers,
                serialInput: nextQuantity < line.quantity ? line.serialNumbers.slice(0, nextQuantity).join(', ') : line.serialInput,
              }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
    this.recordCartAudit({
      action: 'quantity',
      product: beforeLine.product,
      beforeQuantity: beforeLine.quantity,
      afterQuantity: nextQuantity,
      beforeLine,
    });
    this.refreshPriceQuote();
  }

  protected setQuantity(productId: string, value: string | number | null): void {
    const beforeLine = this.cart().find((line) => line.product.id === productId);
    const displayQuantity = value === null || value === '' ? 0 : Number(value);
    const quantity = beforeLine ? displayQuantity * beforeLine.unitFactor : 0;
    if (!beforeLine || !Number.isInteger(displayQuantity) || displayQuantity < 1 || displayQuantity > this.maxCartQuantity(beforeLine.product.stock, beforeLine.unitFactor)) {
      this.cartNotice.set('Jumlah harus bilangan bulat 1–9.999 dan tidak boleh melebihi stok tersedia.');
      return;
    }
    if (quantity === beforeLine.quantity) return;
    this.cart.update((lines) => lines.map((line) => line.product.id !== productId ? line : {
      ...line,
      quantity,
      reservationId: undefined,
      serialNumbers: line.serialNumbers.slice(0, quantity),
      serialInput: line.serialNumbers.slice(0, quantity).join(', '),
    }));
    this.recordCartAudit({
      action: 'quantity',
      product: beforeLine.product,
      beforeQuantity: beforeLine.quantity,
      afterQuantity: quantity,
      beforeLine,
    });
    this.cartNotice.set('');
    this.refreshPriceQuote();
  }

  protected maxCartQuantity(stock: number, unitFactor = 1): number {
    return Math.max(0, Math.min(MAX_POS_LINE_QUANTITY, Math.floor(Math.min(Number(stock) || 0, 100000) / Math.max(1, unitFactor))));
  }

  protected displayCartQuantity(line: CartLine): number {
    return line.quantity / line.unitFactor;
  }

  protected cartUnitName(line: CartLine): string {
    return line.product.unitConversions?.find((unit) => unit.baseQuantity === line.unitFactor)?.unitName ?? line.product.unit;
  }

  protected setCartUnit(productId: string, unitFactor: number): void {
    const line = this.cart().find((item) => item.product.id === productId);
    if (!line) return;
    const nextFactor = line.product.unitConversions?.find((unit) => unit.baseQuantity === unitFactor)?.baseQuantity ?? 1;
    const displayQuantity = line.quantity / line.unitFactor;
    const nextQuantity = displayQuantity * nextFactor;
    if (!Number.isInteger(nextQuantity) || nextQuantity > line.product.stock || displayQuantity > this.maxCartQuantity(line.product.stock, nextFactor)) {
      this.cartNotice.set('Stok tidak cukup untuk unit konversi yang dipilih.');
      return;
    }
    this.cart.update((lines) => lines.map((item) => item.product.id !== productId ? item : {
      ...item,
      quantity: nextQuantity,
      unitFactor: nextFactor,
      reservationId: undefined,
    }));
    this.cartNotice.set('');
    this.refreshPriceQuote();
  }

  protected removeFromCart(productId: string): void {
    const beforeLine = this.cart().find((line) => line.product.id === productId);
    if (!beforeLine) return;
    this.cart.update((lines) => lines.filter((line) => line.product.id !== productId));
    this.recordCartAudit({
      action: 'remove',
      product: beforeLine.product,
      beforeQuantity: beforeLine.quantity,
      afterQuantity: 0,
      beforeLine,
    });
    this.refreshPriceQuote();
  }

  protected async scanProduct(): Promise<void> {
    const code = this.scanInput().trim();
    if (!code) return;
    this.scanInput.set('');
    try {
      const response = await new Promise<PageResponse<Product>>((resolve, reject) => {
        this.api.getProducts({
          page: 1,
          limit: 10,
          search: code,
          warehouseId: this.selectedWarehouseId() || undefined,
        }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: resolve, error: reject });
      });
      const normalizedCode = code.toLocaleLowerCase('id-ID');
      const product = response.data.find((item) =>
        [item.barcode, item.sku].some((value) => value?.trim().toLocaleLowerCase('id-ID') === normalizedCode),
      );
      if (!product) {
        this.cartNotice.set(`Barcode/SKU "${code}" tidak ditemukan secara tepat.`);
        return;
      }
      this.addToCart(product, 'scan');
    } catch (error) {
      this.handleError(error, 'Pemindaian produk gagal. Coba cari produk secara manual.');
    }
  }

  protected undoCartAudit(entry: CartAuditEntry): void {
    if (entry.undone || entry.action === 'undo') return;
    const currentLine = this.cart().find((line) => line.product.id === entry.productId);
    this.cart.update((lines) => {
      const remaining = lines.filter((line) => line.product.id !== entry.productId);
      if (!entry.beforeLine) return remaining;
      return [...remaining, entry.beforeLine];
    });
    this.cartAudit.update((entries) => entries.map((item) =>
      item.id === entry.id ? { ...item, undone: true } : item,
    ));
    this.recordCartAudit({
      action: 'undo',
      product: currentLine?.product ?? entry.product,
      beforeQuantity: currentLine?.quantity ?? 0,
      afterQuantity: entry.beforeQuantity,
      beforeLine: currentLine,
    });
    this.refreshPriceQuote();
  }

  protected toggleLargeText(): void {
    this.largeText.update((enabled) => !enabled);
    this.saveAccessibilityPreferences();
  }

  protected toggleHighContrast(): void {
    this.highContrast.update((enabled) => !enabled);
    this.saveAccessibilityPreferences();
  }

  private recordCartAudit(input: Omit<CartAuditEntry, 'id' | 'productId' | 'productName' | 'createdAt'> & { product: Product }): void {
    const entry: CartAuditEntry = {
      id: crypto.randomUUID(),
      productId: input.product.id,
      product: input.product,
      productName: input.product.name,
      action: input.action,
      beforeQuantity: input.beforeQuantity,
      afterQuantity: input.afterQuantity,
      beforeLine: input.beforeLine,
      createdAt: new Date().toISOString(),
    };
    this.cartAudit.update((entries) => [entry, ...entries].slice(0, 30));
  }

  private loadAccessibilityPreferences(userId: string): void {
    try {
      const preferences = JSON.parse(localStorage.getItem(`pos-accessibility:${userId}`) ?? '{}') as {
        largeText?: boolean;
        highContrast?: boolean;
      };
      this.largeText.set(preferences.largeText === true);
      this.highContrast.set(preferences.highContrast === true);
    } catch (error) {
      this.handleError(error, 'Preferensi aksesibilitas POS tidak dapat dibaca.');
    }
  }

  private saveAccessibilityPreferences(): void {
    const userId = this.auth.user()?.id;
    if (!userId) return;
    try {
      localStorage.setItem(`pos-accessibility:${userId}`, JSON.stringify({
        largeText: this.largeText(),
        highContrast: this.highContrast(),
      }));
    } catch (error) {
      this.handleError(error, 'Preferensi aksesibilitas POS tidak dapat disimpan di perangkat ini.');
    }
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

  protected setReservation(productId: string, reservationId: string, serialNumbers?: string[]): void {
    const selected = this.reservations().find((reservation) => reservation.id === reservationId);
    const reservedSerialNumbers = selected?.serialNumbers ?? serialNumbers;
    this.cart.update((lines) => lines.map((line) =>
      line.product.id === productId
        ? {
            ...line,
            reservationId: reservationId || undefined,
            ...(reservedSerialNumbers ? {
              serialNumbers: [...reservedSerialNumbers],
              serialInput: reservedSerialNumbers.join(', '),
            } : {}),
          }
        : line,
    ));
  }

  protected matchingBackorders(productId: string, quantity: number): PosInventoryReservation[] {
    return this.reservations().filter((reservation) =>
      reservation.productId === productId &&
      Number(reservation.quantity) === quantity &&
      reservation.status === 'backordered',
    );
  }

  protected setItemNote(productId: string, note: string): void {
    this.cart.update((lines) => lines.map((line) =>
      line.product.id === productId ? { ...line, note } : line,
    ));
  }

  protected createReservationForLine(line: CartLine): void {
    this.errorMessage.set('');
    this.reservationNotice.set('');
    this.inventoryApi.createPosReservation({
      productId: line.product.id,
      quantity: line.quantity,
      warehouseId: this.selectedWarehouseId(),
      ...(line.product.trackingMode === 'serial_number' ? { serialNumbers: line.serialNumbers } : {}),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (reservation) => {
        if (reservation.status === 'reserved') {
          this.setReservation(line.product.id, reservation.id, reservation.serialNumbers);
          this.reservationNotice.set('Stok berhasil dicadangkan untuk checkout ini.');
        } else {
          this.setReservation(line.product.id, '');
          this.reservationNotice.set('Backorder dibuat. Stok akan dicadangkan otomatis saat tersedia; muat ulang status sebelum checkout.');
        }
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

  protected refreshReservationStatus(): void {
    this.loadReservations(this.selectedWarehouseId());
  }

  protected async checkout(): Promise<void> {
    if (this.trainingMode()) {
      if (!this.cart().length) {
        this.errorMessage.set('Tambahkan produk untuk menjalankan simulasi latihan.');
        return;
      }
      this.errorMessage.set('');
      this.trainingMessage.set(
        `Simulasi selesai: ${this.itemCount()} item, total ${formatMoney(this.totalWithTax())}. Tidak ada penjualan, pembayaran, atau perubahan stok yang dibuat.`,
      );
      return;
    }
    const paidAmount = this.paymentMethod() === 'mixed'
      ? this.splitTenderTotal()
      : ['gift_card', 'store_credit', 'on_account'].includes(this.paymentMethod()) ? 0 : (this.paymentAmount() ?? 0);
    if (!this.taxRateLoaded()) {
      this.errorMessage.set('Pengaturan pajak belum dimuat. Coba muat ulang halaman.');
      return;
    }
    if (this.splitBillEnabled() && (!this.isOnline() || this.salesChannel() !== 'in_store')) {
      this.errorMessage.set('Split bill hanya tersedia saat online untuk transaksi di toko.');
      return;
    }
    if (this.splitBillEnabled() && (this.discount() > 0 || this.couponCode().trim() || this.loyaltyPointsToRedeem() > 0 || this.giftCardCode().trim() || this.storeCreditTender() > 0)) {
      this.errorMessage.set('Hapus diskon, promosi, kupon, poin, gift card, dan store credit sebelum memisahkan tagihan.');
      return;
    }
    if (this.splitBillEnabled() && (this.giftReceipt() || this.businessInvoiceEnabled())) {
      this.errorMessage.set('Matikan struk hadiah dan faktur bisnis untuk split bill.');
      return;
    }
    if (this.splitBillEnabled() && this.splitBillTotals().some((amount) => amount <= 0)) {
      this.errorMessage.set('Tempatkan barang ke kedua tagihan sebelum checkout.');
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
    if (!this.splitBillEnabled() && this.paymentMethod() !== 'on_account' && paidAmount < this.remainingPayment()) {
      this.errorMessage.set('Jumlah pembayaran setelah gift card masih kurang.');
      return;
    }
    if (['qris', 'edc'].includes(this.paymentMethod()) &&
        Math.round(paidAmount * 100) !== Math.round(this.remainingPayment() * 100)) {
      this.errorMessage.set('Untuk QRIS atau EDC, jumlah yang dibayar harus sama persis dengan total transaksi.');
      return;
    }
    if (this.paymentMethod() === 'mixed' &&
        Math.round(paidAmount * 100) !== Math.round(this.totalWithTax() * 100)) {
      this.errorMessage.set('Jumlah seluruh metode pembayaran harus sama persis dengan total transaksi.');
      return;
    }
    if (['qris', 'edc'].includes(this.paymentMethod()) && !this.paymentConfirmed()) {
      this.errorMessage.set('Konfirmasikan bahwa pembayaran QRIS atau EDC sudah berhasil sebelum melanjutkan.');
      return;
    }
    if (this.paymentMethod() === 'mixed' && this.splitNeedsConfirmation() && !this.paymentConfirmed()) {
      this.errorMessage.set('Verifikasi pembayaran QRIS atau EDC dalam rincian pembayaran campuran.');
      return;
    }
    if (this.auth.user()?.role === 'salesman' && !this.selectedCustomerId()) {
      this.errorMessage.set('Pilih customer yang ditangani sebelum menyelesaikan penjualan.');
      return;
    }
    if (this.businessInvoiceEnabled() &&
        (!this.businessInvoiceCompany().trim() ||
         !this.businessInvoiceTaxId().trim() ||
         !this.businessInvoiceAddress().trim())) {
      this.errorMessage.set('Lengkapi nama perusahaan, identitas pajak, dan alamat penagihan untuk faktur bisnis.');
      return;
    }

    if (!window.confirm(this.splitBillEnabled()
      ? `Konfirmasi split bill ${formatMoney(this.splitBillTotals()[0])} dan ${formatMoney(this.splitBillTotals()[1])}?`
      : `Konfirmasi checkout ${this.itemCount()} item dengan total ${formatMoney(this.totalWithTax())}?`)) return;
    this.errorMessage.set('');
    this.submitting.set(true);
    const request = this.buildCheckoutRequest();
    const idempotencyKey = crypto.randomUUID();
    const userId = this.auth.user()?.id;
    if (userId && !(await this.removeCashierDraft(String(userId)))) {
      this.submitting.set(false);
      return;
    }
    const checkoutRequest = this.splitBillEnabled()
      ? this.api.checkoutSplitBill(this.buildSplitBillRequest(), idempotencyKey).pipe(map((result) => {
          this.splitBillReceipts.set(result.sales);
          return result.sales[0];
        }))
      : this.api.checkout(request, idempotencyKey);
    checkoutRequest
      .subscribe({
        next: (sale) => {
          if (!this.splitBillEnabled()) this.splitBillReceipts.set([]);
          const userId = this.auth.user()?.id;
          if (userId) void this.removeCashierDraft(String(userId));
          this.successSale.set({
            ...sale,
            giftReceipt: request.giftReceipt,
            businessInvoice: request.businessInvoice ?? null,
          });
          this.voidReasonDraft.set('');
          this.voidRequestSubmitted.set(false);
          this.voidRequestMessage.set('');
          this.cart.set([]);
          this.refreshPriceQuote();
          this.paymentAmount.set(null);
          this.paymentMethod.set('cash');
          this.storeCreditAmount.set(null);
          this.paymentConfirmed.set(false);
          this.splitBillEnabled.set(false);
          this.splitBillAssignment.set({});
          this.giftCardCode.set('');
          this.giftCard.set(null);
          this.discountAmount.set(null);
          this.tipAmount.set(null);
          this.couponCode.set('');
          this.loyaltyPointsToRedeem.set(0);
          this.fulfillmentType.set('counter');
          this.giftReceipt.set(false);
          this.businessInvoiceEnabled.set(false);
          this.businessInvoiceCompany.set('');
          this.businessInvoiceTaxId.set('');
          this.businessInvoiceAddress.set('');
          this.recipientName.set('');
          this.deliveryAddress.set('');
          this.pickupLocation.set('');
          this.submitting.set(false);
          this.loadWorkspace();
        },
        error: (error: unknown) => {
          const response = error instanceof HttpErrorResponse ? error : null;
          if (this.splitBillEnabled()) {
            this.handleError(error, 'Split bill gagal dibuat. Tidak ada tagihan yang disimpan.');
            this.submitting.set(false);
            return;
          }
          if (response?.status === 0 || !this.isOnline()) {
            const userId = this.auth.user()?.id;
            if (!userId) {
              this.handleError(error, 'Transaksi offline tidak dapat disimpan untuk pengguna ini.');
              return;
            }
            const productSnapshots = this.cart().map(({ product }) => {
              const { costPrice: _costPrice, ...safeProduct } = product;
              return safeProduct;
            });
            void this.offlineStore.enqueue(String(userId), idempotencyKey, request, productSnapshots).then(async () => {
              await this.loadOfflineQueue(String(userId));
              await this.removeCashierDraft(String(userId));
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

  protected searchTransactions(): void {
    const query = this.transactionSearchQuery().trim();
    if (query.length < 3) {
      this.transactionSearchError.set('Masukkan minimal 3 karakter untuk mencari transaksi.');
      this.transactionSearchResults.set([]);
      return;
    }
    this.transactionSearchLoading.set(true);
    this.transactionSearchError.set('');
    this.transactionSearchSelected.set(null);
    this.posOperationsApi.searchSales(query).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (results) => {
        this.transactionSearchResults.set(results);
        this.transactionSearchLoading.set(false);
      },
      error: (error: unknown) => {
        this.transactionSearchError.set(apiErrorMessage(error, 'Pencarian transaksi gagal.'));
        this.transactionSearchResults.set([]);
        this.transactionSearchLoading.set(false);
      },
    });
  }

  protected resendTransactionReceipt(sale: Sale): void {
    this.receiptResendLoading.set(true);
    this.receiptResendMessage.set('');
    this.posOperationsApi.resendSaleReceipt(sale.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.receiptResendMessage.set('Struk digital masuk antrean pengiriman email.');
        this.receiptResendLoading.set(false);
      },
      error: (error: unknown) => {
        this.receiptResendMessage.set(apiErrorMessage(error, 'Struk tidak dapat dikirim ulang.'));
        this.receiptResendLoading.set(false);
      },
    });
  }

  protected async parkCurrentCart(): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId || !this.cart().length || this.parkingCart()) return;
    this.parkingCart.set(true);
    const name = this.parkedCartName().trim() || `Keranjang ${new Date().toLocaleString('id-ID')}`;
    const parkedCart: ParkedCart = {
      id: crypto.randomUUID(),
      userId: String(userId),
      name,
      items: this.cart().map((line) => ({
        product: line.product,
        quantity: line.quantity,
        serialNumbers: line.serialNumbers,
        note: line.note,
      })),
      warehouseId: this.selectedWarehouseId(),
      customerId: this.selectedCustomerId(),
      discountAmount: this.discountAmount(),
      tipAmount: this.tipAmount(),
      couponCode: this.couponCode(),
      loyaltyPoints: this.loyaltyPointsToRedeem(),
      channel: this.salesChannel(),
      fulfillmentType: this.fulfillmentType(),
      recipientName: this.recipientName(),
      deliveryAddress: this.deliveryAddress(),
      pickupLocation: this.pickupLocation(),
      createdAt: new Date().toISOString(),
    };
    try {
      await this.offlineStore.saveParkedCart(parkedCart);
      if (this.isOnline()) {
        try {
          await firstValueFrom(this.posOperationsApi.saveCashierDraft(parkedCart));
        } catch {
          this.offlineMessage.set(`Keranjang "${name}" tersimpan di perangkat ini. Sinkronisasi server gagal, coba lagi saat koneksi stabil.`);
        }
      }
      await this.loadParkedCarts(String(userId));
      this.clearCurrentCart(false);
      this.parkedCartName.set('');
      if (!this.offlineMessage().includes('Sinkronisasi server gagal')) {
        this.offlineMessage.set(this.isOnline()
          ? `Keranjang "${name}" tersimpan dan dapat dipulihkan dari perangkat lain.`
          : `Keranjang "${name}" disimpan di perangkat ini.`);
      }
      this.refreshPriceQuote();
    } catch (error) {
      this.handleError(error, 'Keranjang tidak dapat disimpan di perangkat ini.');
    } finally {
      this.parkingCart.set(false);
    }
  }

  protected async resumeParkedCart(parkedCart: ParkedCart): Promise<void> {
    if (this.resumingCartId()) return;
    if (this.cart().length && !window.confirm('Keranjang aktif akan diganti. Lanjutkan?')) return;
    this.resumingCartId.set(parkedCart.id);
    this.cart.set(parkedCart.items.map((item) => ({
      product: item.product,
      quantity: item.quantity,
      unitFactor: 1,
      serialInput: item.serialNumbers.join(', '),
      serialNumbers: item.serialNumbers,
      note: item.note ?? '',
    })));
    this.selectedWarehouseId.set(parkedCart.warehouseId);
    this.selectedCustomerId.set(parkedCart.customerId);
    this.discountAmount.set(parkedCart.discountAmount);
    this.tipAmount.set(parkedCart.tipAmount ?? null);
    this.couponCode.set(parkedCart.couponCode);
    this.loyaltyPointsToRedeem.set(parkedCart.loyaltyPoints);
    this.salesChannel.set(parkedCart.channel);
    this.fulfillmentType.set(parkedCart.fulfillmentType);
    this.recipientName.set(parkedCart.recipientName);
    this.deliveryAddress.set(parkedCart.deliveryAddress);
    this.pickupLocation.set(parkedCart.pickupLocation);
    this.paymentAmount.set(null);
    this.paymentMethod.set('cash');
    this.paymentConfirmed.set(false);
    this.giftCardCode.set('');
    this.giftCard.set(null);
    this.storeCreditAmount.set(null);
    this.refreshPriceQuote();
    try {
      await this.offlineStore.deleteParkedCart(parkedCart.id);
      if (this.isOnline()) {
        await firstValueFrom(this.posOperationsApi.deleteCashierDraft(parkedCart.id));
      }
      const userId = this.auth.user()?.id;
      if (userId) await this.loadParkedCarts(String(userId));
      this.errorMessage.set('');
      this.offlineMessage.set(`Keranjang "${parkedCart.name}" dipulihkan. Konfirmasi kembali harga, stok, dan pembayaran.`);
    } catch (error) {
      this.handleError(error, 'Keranjang dipulihkan tetapi gagal dihapus dari daftar parkir.');
    } finally {
      this.resumingCartId.set('');
    }
  }

  protected restoreRecoverableCashierDraft(): void {
    const draft = this.recoverableCashierDraft();
    if (!draft) return;
    if (this.cart().length && !window.confirm('Keranjang aktif akan diganti. Lanjutkan?')) return;
    this.cart.set(draft.items.map((item) => ({
      product: item.product,
      quantity: item.quantity,
      unitFactor: 1,
      serialInput: item.serialNumbers.join(', '),
      serialNumbers: [...item.serialNumbers],
      note: item.note ?? '',
    })));
    const defaultWarehouseId =
      this.warehouses().find((warehouse) => warehouse.isPosDefault)?.id ?? this.warehouses()[0]?.id ?? '';
    this.selectedWarehouseId.set(
      this.warehouses().some((warehouse) => warehouse.id === draft.warehouseId)
        ? draft.warehouseId
        : defaultWarehouseId,
    );
    this.selectedCustomerId.set(draft.customerId);
    this.discountAmount.set(draft.discountAmount);
    this.tipAmount.set(draft.tipAmount ?? null);
    this.couponCode.set(draft.couponCode);
    this.loyaltyPointsToRedeem.set(draft.loyaltyPoints);
    this.salesChannel.set(draft.channel);
    this.fulfillmentType.set(draft.fulfillmentType);
    this.recipientName.set('');
    this.deliveryAddress.set('');
    this.pickupLocation.set('');
    this.businessInvoiceEnabled.set(false);
    this.businessInvoiceCompany.set('');
    this.businessInvoiceTaxId.set('');
    this.businessInvoiceAddress.set('');
    this.giftReceipt.set(false);
    this.paymentAmount.set(null);
    this.paymentMethod.set('cash');
    this.paymentConfirmed.set(false);
    this.giftCardCode.set('');
    this.giftCard.set(null);
    this.storeCreditAmount.set(null);
    this.recoverableCashierDraft.set(null);
    this.refreshPriceQuote();
    this.offlineMessage.set(
      'Draft dipulihkan. Periksa kembali harga, stok, pelanggan, dan data pengiriman; informasi pembayaran tidak dipulihkan.',
    );
  }

  protected async discardRecoverableCashierDraft(): Promise<void> {
    const userId = this.auth.user()?.id;
    this.recoverableCashierDraft.set(null);
    if (userId) await this.removeCashierDraft(String(userId));
  }

  protected async deleteParkedCart(parkedCart: ParkedCart): Promise<void> {
    try {
      await this.offlineStore.deleteParkedCart(parkedCart.id);
      if (this.isOnline()) {
        await firstValueFrom(this.posOperationsApi.deleteCashierDraft(parkedCart.id));
      }
      const userId = this.auth.user()?.id;
      if (userId) await this.loadParkedCarts(String(userId));
    } catch (error) {
      this.handleError(error, 'Keranjang parkir gagal dihapus.');
    }
  }

  private async loadParkedCarts(userId: string): Promise<void> {
    try {
      const local = await this.offlineStore.listParkedCarts(userId);
      if (!this.isOnline()) {
        this.parkedCarts.set(local);
        return;
      }
      try {
        const remote = await firstValueFrom(this.posOperationsApi.listCashierDrafts(userId));
        const carts = new Map([...local, ...remote].map((cart) => [cart.id, cart]));
        this.parkedCarts.set([...carts.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      } catch {
        this.parkedCarts.set(local);
      }
    } catch (error) {
      this.handleError(error, 'Daftar keranjang parkir tidak dapat dimuat.');
    }
  }

  private async loadRecoverableCashierDraft(userId: string): Promise<void> {
    try {
      const draft = await this.offlineStore.getCashierDraft(userId);
      if (!this.cart().length) this.recoverableCashierDraft.set(draft);
    } catch (error) {
      this.handleError(error, 'Draft kasir tidak dapat dimuat dari penyimpanan perangkat.');
    }
  }

  private async removeCashierDraft(userId: string): Promise<boolean> {
    this.cashierDraftGeneration += 1;
    if (this.recoverableCashierDraft()?.userId === userId) {
      this.recoverableCashierDraft.set(null);
    }
    try {
      await this.offlineStore.deleteCashierDraft(userId);
      return true;
    } catch (error) {
      this.handleError(error, 'Draft kasir lama gagal dihapus dari perangkat.');
      return false;
    }
  }

  protected clearCurrentCart(confirmDiscard = true): void {
    if (confirmDiscard && this.cart().length &&
        !window.confirm(`Kosongkan keranjang berisi ${this.itemCount()} item?`)) return;
    const userId = this.auth.user()?.id;
    if (userId) void this.removeCashierDraft(String(userId));
    this.cart.set([]);
    this.selectedCustomerId.set('');
    this.discountAmount.set(null);
    this.tipAmount.set(null);
    this.couponCode.set('');
    this.loyaltyPointsToRedeem.set(0);
    this.salesChannel.set('in_store');
    this.fulfillmentType.set('counter');
    this.recipientName.set('');
    this.deliveryAddress.set('');
    this.pickupLocation.set('');
    this.paymentAmount.set(null);
    this.paymentMethod.set('cash');
    this.giftCardCode.set('');
    this.giftCard.set(null);
    this.storeCreditAmount.set(null);
    this.paymentConfirmed.set(false);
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

  protected setPaymentMethod(method: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'gift_card' | 'store_credit' | 'on_account' | 'mixed'): void {
    this.paymentMethod.set(method);
    this.paymentAmount.set(null);
    this.storeCreditAmount.set(null);
    this.paymentConfirmed.set(false);
    if (method === 'mixed') this.splitTenders.set(defaultSplitTenders());
    if (method === 'on_account' || method === 'store_credit' || method === 'mixed') {
      this.giftCardCode.set('');
      this.giftCard.set(null);
    }
  }

  protected setSplitTenderAmount(index: number, amount: number | null): void {
    this.splitTenders.update((tenders) => tenders.map((tender, current) =>
      current === index ? { ...tender, amount } : tender));
  }

  protected setSplitTenderMethod(index: number, method: SplitTenderMethod): void {
    this.splitTenders.update((tenders) => tenders.map((tender, current) =>
      current === index ? { ...tender, method } : tender));
    this.paymentConfirmed.set(false);
  }

  protected addSplitTender(): void {
    if (this.splitTenders().length >= 3) return;
    const available: SplitTenderMethod[] = ['cash', 'qris', 'edc'];
    const method = available.find((candidate) => !this.splitTenders().some((tender) => tender.method === candidate));
    if (method) this.splitTenders.update((tenders) => [...tenders, { method, amount: null }]);
  }

  protected removeSplitTender(index: number): void {
    if (this.splitTenders().length <= 2) return;
    this.splitTenders.update((tenders) => tenders.filter((_tender, current) => current !== index));
    this.paymentConfirmed.set(false);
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
  unitFactor: number;
  serialInput: string;
  serialNumbers: string[];
  note?: string;
  reservationId?: string;
}
