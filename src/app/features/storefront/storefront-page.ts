import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, interval, switchMap, take, takeWhile } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { InventoryApiService } from '../../core/data-access/inventory-api.service';
import { PosApiService } from '../../core/data-access/pos-api.service';
import { ProductImageSearchApiService } from '../../core/data-access/product-image-search-api.service';
import { StoreShippingApiService, StoreShippingQuote } from '../../core/data-access/store-shipping-api.service';
import { CustomerAccountProfile, CustomerAddress } from '../../shared/models/identity.models';
import { InventoryWarehouse } from '../admin/domain/models/inventory.models';
import { CheckoutRequest, Product, Sale } from '../../shared/models/pos.models';
import { apiErrorMessage } from '../../shared/utils/api-error-message';
import { StoreReorderHandoffService } from './store-reorder-handoff.service';

interface CartLine {
  product: Product;
  quantity: number;
}

interface DetectedBarcode {
  rawValue: string;
}

interface BrowserBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}

interface BrowserBarcodeDetectorConstructor {
  new(options: { formats: string[] }): BrowserBarcodeDetector;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
  selector: 'app-storefront-page',
  styleUrl: './storefront.scss',
  templateUrl: './storefront-page.html',
})
export class StorefrontPage implements OnInit {
  @ViewChild('barcodeVideo') private barcodeVideo?: ElementRef<HTMLVideoElement>;
  protected readonly auth = inject(AuthService);
  private readonly api = inject(PosApiService);
  private readonly imageSearchApi = inject(ProductImageSearchApiService);
  private readonly shippingApi = inject(StoreShippingApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly reorderHandoff = inject(StoreReorderHandoffService);
  private readonly destroyRef = inject(DestroyRef);
  private barcodeStream: MediaStream | null = null;
  private barcodeScanActive = false;

  protected readonly products = signal<Product[]>([]);
  protected readonly cart = signal<CartLine[]>([]);
  protected readonly warehouses = signal<InventoryWarehouse[]>([]);
  protected readonly profile = signal<CustomerAccountProfile | null>(null);
  protected readonly addresses = signal<CustomerAddress[]>([]);
  protected readonly selectedAddressId = signal('');
  protected readonly currentSale = signal<Sale | null>(null);
  protected readonly search = signal('');
  protected readonly imageSearchResults = signal<Product[] | null>(null);
  protected readonly imageSearching = signal(false);
  protected readonly scannedBarcode = signal('');
  protected readonly barcodeScanning = signal(false);
  protected readonly fulfillmentType = signal<'pickup' | 'delivery'>('pickup');
  protected readonly paymentMethod = signal<'bank_transfer' | 'card'>('bank_transfer');
  protected readonly recipientName = signal('');
  protected readonly deliveryAddress = signal('');
  protected readonly deliveryPostalCode = signal('');
  protected readonly shippingQuote = signal<StoreShippingQuote | null>(null);
  protected readonly shippingQuoteLoading = signal(false);
  protected readonly pickupLocation = signal('');
  protected readonly selectedWarehouseId = signal('');
  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly isCustomer = computed(() => this.auth.user()?.role === 'customer');
  protected readonly filteredProducts = computed(() => {
    const term = this.search().trim().toLowerCase();
    const source = this.imageSearchResults() ?? this.products();
    return source.filter((product) =>
      !term || `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(term),
    );
  });
  protected readonly total = computed(() =>
    this.cart().reduce((sum, line) => sum + line.product.salePrice * line.quantity, 0),
  );
  protected readonly selectedWarehouse = computed(() =>
    this.warehouses().find((warehouse) => warehouse.id === this.selectedWarehouseId()) ?? null,
  );

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.stopBarcodeScan());
    if (this.isCustomer()) this.loadCustomerCheckoutData();
    else this.loadProducts();
  }

  protected selectWarehouse(warehouseId: string): void {
    this.selectedWarehouseId.set(warehouseId);
    const warehouse = this.warehouses().find((item) => item.id === warehouseId);
    if (warehouse) this.pickupLocation.set(warehouse.name);
    this.loadProducts(warehouseId);
  }

  protected addToCart(product: Product): void {
    this.cart.update((lines) => {
      const current = lines.find((line) => line.product.id === product.id);
      return current
        ? lines.map((line) => line.product.id === product.id
          ? { ...line, quantity: line.quantity + 1 }
          : line)
        : [...lines, { product, quantity: 1 }];
    });
    this.shippingQuote.set(null);
    this.successMessage.set('');
  }

  protected updateSearch(value: string): void {
    this.search.set(value);
    if (value) this.imageSearchResults.set(null);
  }

  protected async searchProductsByImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const image = input.files?.[0];
    input.value = '';
    if (!image) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 5 * 1024 * 1024) {
      this.errorMessage.set('Pilih foto JPEG, PNG, atau WebP dengan ukuran maksimum 5 MB.');
      return;
    }
    this.imageSearching.set(true);
    this.errorMessage.set('');
    try {
      const result = await firstValueFrom(this.imageSearchApi.search(image));
      this.imageSearchResults.set(result.products);
      this.search.set('');
      this.successMessage.set(result.products.length
        ? `Ditemukan ${result.products.length} produk dari foto${result.queryTerms.length ? `: ${result.queryTerms.slice(0, 4).join(', ')}` : ''}.`
        : 'Tidak ditemukan produk yang cocok dari foto tersebut.');
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Pencarian dari foto gagal.'));
    } finally {
      this.imageSearching.set(false);
    }
  }

  protected async scanBarcode(): Promise<void> {
    const code = this.scannedBarcode().trim();
    if (!code) {
      this.errorMessage.set('Pindai atau masukkan barcode produk terlebih dahulu.');
      return;
    }
    this.errorMessage.set('');
    try {
      const page = await firstValueFrom(this.api.getProducts({ page: 1, limit: 100, search: code }));
      const product = page.data.find((item) => item.active && (item.barcode === code || item.sku === code));
      if (!product) {
        this.errorMessage.set('Barcode tidak ditemukan pada katalog aktif.');
        return;
      }
      this.addToCart(product);
      this.scannedBarcode.set('');
      this.successMessage.set(`${product.name} ditambahkan ke keranjang.`);
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Produk dengan barcode tersebut gagal dicari.'));
    }
  }

  protected async startBarcodeCamera(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.errorMessage.set('Browser ini tidak menyediakan akses kamera. Masukkan barcode secara manual.');
      return;
    }
    const Detector = (window as Window & { BarcodeDetector?: BrowserBarcodeDetectorConstructor }).BarcodeDetector;
    if (!Detector) {
      this.errorMessage.set('Pemindaian kamera tidak didukung browser ini. Masukkan barcode secara manual.');
      return;
    }
    try {
      this.barcodeStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      const video = this.barcodeVideo?.nativeElement;
      if (!video) {
        this.stopBarcodeScan();
        this.errorMessage.set('Panel kamera tidak tersedia.');
        return;
      }
      video.srcObject = this.barcodeStream;
      await video.play();
      this.barcodeScanActive = true;
      this.barcodeScanning.set(true);
      this.errorMessage.set('');
      void this.detectNextBarcode(new Detector({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'],
      }), video);
    } catch (error) {
      this.stopBarcodeScan();
      this.errorMessage.set(apiErrorMessage(error, 'Kamera tidak dapat dibuka. Periksa izin kamera browser.'));
    }
  }

  protected stopBarcodeScan(): void {
    this.barcodeScanActive = false;
    this.barcodeScanning.set(false);
    this.barcodeStream?.getTracks().forEach((track) => track.stop());
    this.barcodeStream = null;
    if (this.barcodeVideo) this.barcodeVideo.nativeElement.srcObject = null;
  }

  private async detectNextBarcode(detector: BrowserBarcodeDetector, video: HTMLVideoElement): Promise<void> {
    if (!this.barcodeScanActive) return;
    try {
      const [barcode] = await detector.detect(video);
      if (barcode?.rawValue) {
        this.stopBarcodeScan();
        this.scannedBarcode.set(barcode.rawValue);
        await this.scanBarcode();
        return;
      }
    } catch (error) {
      this.stopBarcodeScan();
      this.errorMessage.set(apiErrorMessage(error, 'Kamera gagal membaca barcode.'));
      return;
    }
    window.setTimeout(() => void this.detectNextBarcode(detector, video), 300);
  }

  protected changeQuantity(productId: string, quantity: number): void {
    if (!Number.isInteger(quantity) || quantity < 1) {
      this.cart.update((lines) => lines.filter((line) => line.product.id !== productId));
      this.shippingQuote.set(null);
      return;
    }
    this.cart.update((lines) => lines.map((line) =>
      line.product.id === productId ? { ...line, quantity } : line,
    ));
    this.shippingQuote.set(null);
  }

  protected selectSavedAddress(id: string): void {
    this.selectedAddressId.set(id);
    const address = this.addresses().find((candidate) => candidate.id === id);
    if (!address) return;
    this.recipientName.set(address.recipientName);
    this.deliveryAddress.set([address.address, address.city, address.province, address.postalCode]
      .filter(Boolean).join(', '));
    this.deliveryPostalCode.set(address.postalCode ?? '');
    this.shippingQuote.set(null);
  }

  protected setFulfillmentType(type: 'pickup' | 'delivery'): void {
    this.fulfillmentType.set(type);
    this.shippingQuote.set(null);
  }

  protected setDeliveryAddress(value: string): void {
    this.deliveryAddress.set(value);
    this.shippingQuote.set(null);
  }

  protected setDeliveryPostalCode(value: string): void {
    this.deliveryPostalCode.set(value.replace(/\D/g, '').slice(0, 10));
    this.shippingQuote.set(null);
  }

  protected calculateShipping(): void {
    const postalCode = this.deliveryPostalCode().trim();
    if (!/^\d{5,10}$/.test(postalCode) || !this.cart().length) {
      this.errorMessage.set('Masukkan kode pos 5–10 digit dan isi keranjang sebelum menghitung ongkir.');
      return;
    }
    this.shippingQuoteLoading.set(true);
    this.shippingApi.quote({
      postalCode,
      items: this.cart().map(({ product, quantity }) => ({ productId: product.id, quantity })),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (quote) => { this.shippingQuote.set(quote); this.shippingQuoteLoading.set(false); this.errorMessage.set(''); },
      error: (error: unknown) => { this.shippingQuote.set(null); this.shippingQuoteLoading.set(false); this.errorMessage.set(apiErrorMessage(error, 'Tarif pengiriman belum tersedia untuk kode pos ini.')); },
    });
  }

  protected checkout(): void {
    const warehouse = this.selectedWarehouse();
    if (!this.isCustomer()) {
      this.errorMessage.set('Masuk atau buat akun pelanggan sebelum membayar pesanan.');
      return;
    }
    if (!warehouse) {
      this.errorMessage.set('Tidak ada gudang aktif pada cabang akun Anda.');
      return;
    }
    if (!this.cart().length) {
      this.errorMessage.set('Tambahkan produk sebelum checkout.');
      return;
    }
    const fulfillment = this.fulfillmentType();
    const pickupLocation = this.pickupLocation().trim() || warehouse.name;
    const recipientName = this.recipientName().trim() || this.profile()?.name || '';
    const deliveryAddress = this.deliveryAddress().trim() || this.profile()?.address || '';
    if (fulfillment === 'delivery' && (!recipientName || !deliveryAddress)) {
      this.errorMessage.set('Nama penerima dan alamat pengiriman wajib diisi.');
      return;
    }
    if (fulfillment === 'delivery' && (!this.shippingQuote() || this.shippingQuote()!.postalCode !== this.deliveryPostalCode().trim())) {
      this.errorMessage.set('Hitung ongkir untuk alamat dan keranjang saat ini sebelum checkout.');
      return;
    }

    const request: CheckoutRequest = {
      items: this.cart().map(({ product, quantity }) => ({ productId: product.id, quantity })),
      warehouseId: warehouse.id,
      discount: { type: 'amount', value: '0' },
      taxRate: '0',
      channel: 'online',
      paymentMethod: this.paymentMethod(),
      fulfillment: fulfillment === 'pickup'
        ? { type: 'pickup', pickupLocation }
        : {
            type: 'delivery', recipientName, address: deliveryAddress, postalCode: this.deliveryPostalCode().trim(),
            shippingZoneId: this.shippingQuote()!.zoneId, quotedShippingAmount: this.shippingQuote()!.amount,
          },
    };

    this.errorMessage.set('');
    this.successMessage.set('');
    this.submitting.set(true);
    this.api.checkout(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (sale) => {
        this.currentSale.set(sale);
        this.cart.set([]);
        this.successMessage.set(sale.status === 'done'
          ? 'Pembayaran berhasil. Pesanan Anda telah dikonfirmasi.'
          : 'Pesanan tercatat. Pembayaran akan diproses melalui tautan invoice.');
        this.submitting.set(false);
        if (sale.status === 'waiting') this.watchPayment(sale.id);
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'Checkout gagal. Periksa stok dan coba kembali.'));
        this.submitting.set(false);
      },
    });
  }

  protected formatMoney(value: number | string): string {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(Number(value));
  }

  private loadCustomerCheckoutData(): void {
    this.api.getMyCustomerProfile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.recipientName.set(profile.name);
        this.deliveryAddress.set(profile.address ?? '');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Profil pelanggan tidak dapat dimuat.')),
    });
    this.api.getMyAddresses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (addresses) => {
        this.addresses.set(addresses);
        const preferred = addresses.find((address) => address.isDefault);
        if (preferred) this.selectSavedAddress(preferred.id);
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Buku alamat tidak dapat dimuat.')),
    });
    this.inventoryApi.getPosWarehouses().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (warehouses) => {
        this.warehouses.set(warehouses);
        const preferred = warehouses.find((warehouse) => warehouse.isPosDefault) ?? warehouses[0];
        if (preferred) {
          this.selectedWarehouseId.set(preferred.id);
          this.pickupLocation.set(preferred.name);
          this.loadProducts(preferred.id);
        } else {
          this.loadProducts();
        }
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Pilihan gudang tidak dapat dimuat.')),
    });
  }

  private loadProducts(warehouseId?: string): void {
    this.loading.set(true);
    this.api.getProducts({ page: 1, limit: 100, ...(warehouseId ? { warehouseId } : {}) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (page) => {
          const products = page.data.filter((product) => product.active);
          this.products.set(products);
          this.restoreReorder(products);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'Katalog tidak dapat dimuat.'));
          this.loading.set(false);
        },
      });
  }

  private restoreReorder(products: Product[]): void {
    const requestedLines = this.reorderHandoff.consume();
    if (!requestedLines) return;
    const productById = new Map(products.map((product) => [product.id, product]));
    const cart = requestedLines.flatMap((line) => {
      const product = productById.get(line.productId);
      return product ? [{ product, quantity: line.quantity }] : [];
    });
    this.cart.set(cart);
    const unavailableCount = requestedLines.length - cart.length;
    this.successMessage.set(unavailableCount
      ? 'Produk tidak aktif dilewati. Keranjang hanya memuat produk yang masih tersedia.'
      : 'Pesanan sebelumnya dimasukkan ke keranjang. Harga dan stok akan diperiksa saat checkout.');
  }

  private watchPayment(saleId: string): void {
    interval(4000).pipe(
      take(120),
      switchMap(() => this.api.getSale(saleId)),
      takeWhile((sale) => sale.status === 'waiting', true),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (sale) => {
        this.currentSale.set(sale);
        if (sale.status === 'done') this.successMessage.set('Pembayaran berhasil. Pesanan Anda telah dikonfirmasi.');
        if (sale.status === 'failed') this.errorMessage.set(sale.failureReason || 'Pembayaran gagal atau invoice kedaluwarsa.');
      },
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Status pembayaran tidak dapat diperbarui.')),
    });
  }
}
