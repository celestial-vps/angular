import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { SavedViewConfiguration } from '../../../../core/data-access/saved-views-api.service';
import { SavedViewsBar } from '../../../../shared/ui/saved-views/saved-views-bar';
import { buildProductViewConfiguration, parseProductViewConfiguration } from './product-saved-view';
import { ProductDataQualityApiService } from '../../../../core/data-access/product-data-quality-api.service';
import { ProductUnitConversionApiService } from '../../../../core/data-access/product-unit-conversion-api.service';
import { UnitApiService } from '../../../../core/data-access/unit-api.service';
import { StoreShippingApiService, StoreShippingZone } from '../../../../core/data-access/store-shipping-api.service';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { PageResponse, Product, ProductBarcodeAlias, ProductRequest, ProductUnitConversion } from '../../../../shared/models/pos.models';
import { ProductDataQualityReport } from '../../../../shared/models/product.models';
import { UnitOfMeasure } from '../../../../shared/models/unit.models';
import { PRODUCT_CATEGORY_REPOSITORY } from '../../application/product-category-repository.token';
import { ProductCategory } from '../../domain/models/product-category.models';
import { VENDOR_REPOSITORY } from '../../application/vendor-repository.token';
import { Vendor } from '../../domain/models/vendor.models';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';
import { UiBadge } from '../../../../shared/ui/badge/ui-badge';
import { UiButton } from '../../../../shared/ui/button/ui-button';
import { UiButtonDirective } from '../../../../shared/ui/button/ui-button.directive';
import { UiControl } from '../../../../shared/ui/control/ui-control';
import { UiFormField } from '../../../../shared/ui/form-field/ui-form-field';
import { UiPagination } from '../../../../shared/ui/pagination/ui-pagination';
import { UiSearchField } from '../../../../shared/ui/search-field/ui-search-field';
import { UiSortHeader } from '../../../../shared/ui/sort-header/ui-sort-header';
import { SpreadsheetImport, SpreadsheetImportColumn } from '../../../../shared/ui/spreadsheet-import/spreadsheet-import';
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';
import { importSpreadsheetRows } from '../../../../shared/utils/spreadsheet-import';
import { SpreadsheetRecord } from '../../../../shared/utils/spreadsheet';
import { printBarcodeLabels } from '../../../../shared/utils/barcode-label-print';

interface ProductForm {
  name: string;
  sku: string;
  category: string;
  categoryId: string;
  categorySearch: string;
  parentProductId: string;
  variantAttributesJson: string;
  vendorId: string;
  vendorSearch: string;
  barcode: string;
  brand: string;
  description: string;
  warrantyDays: number;
  shippingWeightKg: number;
  salePrice: number | null;
  costPrice: number | null;
  stock: number | null;
  minStock: number | null;
  unit: string;
  active: boolean;
}

const emptyProduct = (): ProductForm => ({
  name: '',
  sku: '',
  category: '',
  categoryId: '',
  categorySearch: '',
  parentProductId: '',
  variantAttributesJson: '{}',
  vendorId: '',
  vendorSearch: '',
  barcode: '',
  brand: '',
  description: '',
  warrantyDays: 0,
  shippingWeightKg: 0,
  salePrice: null,
  costPrice: null,
  stock: 0,
  minStock: 0,
  unit: 'pcs',
  active: true,
});

const productImportColumns: SpreadsheetImportColumn[] = [
  { key: 'name', label: 'Nama Produk', required: true },
  { key: 'sku', label: 'SKU', required: true },
  { key: 'category', label: 'Kategori', required: true },
  { key: 'unit', label: 'Satuan', required: true },
  { key: 'salePrice', label: 'Harga Jual', required: true, type: 'number' },
  { key: 'costPrice', label: 'Harga Modal', required: true, type: 'number' },
  { key: 'stock', label: 'Stok Awal', required: true, type: 'number' },
  { key: 'minStock', label: 'Stok Minimum', required: true, type: 'number' },
  { key: 'barcode', label: 'Barcode' },
  { key: 'brand', label: 'Merek' },
  { key: 'description', label: 'Deskripsi' },
  { key: 'warrantyDays', label: 'Garansi (hari)', type: 'number' },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    UiAdminShell,
    UiBadge,
    UiButton,
    UiButtonDirective,
    UiControl,
    UiFormField,
    UiPagination,
    UiSearchField,
    UiSortHeader,
    SpreadsheetImport,
    UiSpinner,
    SavedViewsBar,
  ],
  selector: 'app-product-management-page',
  templateUrl: './product-management-page.html',
})
export class ProductManagementPage implements OnDestroy, OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly productType: 'product' | 'variant' = inject(ActivatedRoute).snapshot.data['productType'] === 'variant' ? 'variant' : 'product';
  private readonly api = inject(POS_REPOSITORY);
  private readonly dataQualityApi = inject(ProductDataQualityApiService);
  private readonly shippingApi = inject(StoreShippingApiService);
  private readonly categoriesRepository = inject(PRODUCT_CATEGORY_REPOSITORY);
  private readonly vendorsRepository = inject(VENDOR_REPOSITORY);
  private readonly router = inject(Router);
  private readonly unitConversionApi = inject(ProductUnitConversionApiService);
  private readonly unitApi = inject(UnitApiService);
  protected readonly formatMoney = formatMoney;

  protected readonly products = signal<Product[]>([]);
  protected readonly units = signal<UnitOfMeasure[]>([]);
  protected readonly shippingZones = signal<StoreShippingZone[]>([]);
  protected readonly shippingZoneDraft = signal({ name: '', postalPrefix: '', baseFee: 0, perKgFee: 0, etaMinDays: 1, etaMaxDays: 5, active: true });
  protected readonly editingShippingZoneId = signal<string | null>(null);
  protected readonly savingShippingZone = signal(false);
  protected readonly productDataQuality = signal<ProductDataQualityReport | null>(null);
  protected readonly loadingProductDataQuality = signal(false);
  protected readonly barcodeAliasProduct = signal<Product | null>(null);
  protected readonly barcodeAliases = signal<ProductBarcodeAlias[]>([]);
  protected readonly productUnitConversions = signal<ProductUnitConversion[]>([]);
  protected readonly unitConversionDraft = signal({ unitName: '', baseQuantity: 1 });
  protected readonly savingUnitConversion = signal(false);
  protected readonly barcodeAliasDraft = signal({ barcode: '', label: '' });
  protected readonly loadingBarcodeAliases = signal(false);
  protected readonly savingBarcodeAlias = signal(false);
  protected readonly parentProducts = signal<Product[]>([]);
  protected readonly loadingParentProducts = signal(false);
  protected readonly categories = signal<ProductCategory[]>([]);
  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly productForm = signal<ProductForm>(emptyProduct());
  protected readonly productSearch = signal('');
  protected readonly productPage = signal(1);
  protected readonly productPageSize = 5;
  protected readonly productTotal = signal(0);
  protected readonly productSortBy = signal('name');
  protected readonly productSortOrder = signal<'asc' | 'desc'>('asc');
  protected readonly savedViewResource = this.productType === 'variant' ? 'admin.product-variants' : 'admin.products';
  protected readonly savedConfiguration = computed<SavedViewConfiguration>(() => buildProductViewConfiguration({
    search: this.productSearch(), sortBy: this.productSortBy(), sortOrder: this.productSortOrder(),
  }));
  protected readonly editingProductId = signal<string | null>(null);
  protected readonly selectedImage = signal<File | null>(null);
  protected readonly productImagePreview = signal<string | null>(null);
  private readonly selectedImageObjectUrl = signal<string | null>(null);
  protected readonly loadingProducts = signal(false);
  protected readonly deactivatingProductId = signal<string | null>(null);
  protected readonly savingProduct = signal(false);
  protected readonly importingProducts = signal(false);
  protected readonly productImportColumns = productImportColumns;
  protected readonly productImportUniqueKeys = ['sku'] as const;
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  ngOnInit(): void {
    this.loadUnits();
    this.loadProducts();
    if (this.productType === 'product') this.loadProductDataQuality();
    this.loadCategories('');
    this.loadVendors('');
    if (this.productType === 'product') this.loadShippingZones();
    if (this.productType === 'variant') this.loadParentProducts();
  }

  protected isVariantPage(): boolean { return this.productType === 'variant'; }

  protected activeUnits(): UnitOfMeasure[] { return this.units().filter((unit) => unit.active); }

  private loadUnits(): void {
    this.unitApi.list().subscribe({
      next: (units) => this.units.set(units),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Master satuan gagal dimuat.')),
    });
  }

  ngOnDestroy(): void {
    this.revokeSelectedImageObjectUrl();
  }

  updateProductField<K extends keyof ProductForm>(field: K, value: ProductForm[K]): void {
    this.productForm.update((form) => ({ ...form, [field]: value }));
  }

  protected updateShippingZone<K extends keyof ReturnType<typeof this.shippingZoneDraft>>(field: K, value: ReturnType<typeof this.shippingZoneDraft>[K]): void {
    this.shippingZoneDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected loadShippingZones(): void {
    this.shippingApi.listZones().subscribe({
      next: (zones) => this.shippingZones.set(zones),
      error: (error: unknown) => this.errorMessage.set(apiErrorMessage(error, 'Tarif ongkir gagal dimuat.')),
    });
  }

  protected editShippingZone(zone: StoreShippingZone): void {
    this.editingShippingZoneId.set(zone.id);
    this.shippingZoneDraft.set({
      name: zone.name, postalPrefix: zone.postalPrefix, baseFee: Number(zone.baseFee),
      perKgFee: Number(zone.perKgFee), etaMinDays: zone.etaMinDays, etaMaxDays: zone.etaMaxDays, active: zone.active,
    });
  }

  protected resetShippingZone(): void {
    this.editingShippingZoneId.set(null);
    this.shippingZoneDraft.set({ name: '', postalPrefix: '', baseFee: 0, perKgFee: 0, etaMinDays: 1, etaMaxDays: 5, active: true });
  }

  protected saveShippingZone(): void {
    const draft = this.shippingZoneDraft();
    if (!draft.name.trim() || !/^\d{1,10}$/.test(draft.postalPrefix) || draft.baseFee < 0 || draft.perKgFee < 0 ||
        draft.etaMinDays < 0 || draft.etaMaxDays < draft.etaMinDays) {
      this.errorMessage.set('Lengkapi zona kode pos, biaya, dan rentang estimasi yang valid.');
      return;
    }
    this.savingShippingZone.set(true);
    const request = {
      name: draft.name.trim(), postalPrefix: draft.postalPrefix, baseFee: String(draft.baseFee), perKgFee: String(draft.perKgFee),
      etaMinDays: draft.etaMinDays, etaMaxDays: draft.etaMaxDays, active: draft.active,
    };
    const save = this.editingShippingZoneId()
      ? this.shippingApi.updateZone(this.editingShippingZoneId()!, request)
      : this.shippingApi.createZone(request);
    save.subscribe({
      next: () => {
        this.successMessage.set('Tarif zona pengiriman tersimpan.');
        this.savingShippingZone.set(false);
        this.resetShippingZone();
        this.loadShippingZones();
      },
      error: (error: unknown) => {
        this.savingShippingZone.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Tarif zona pengiriman gagal disimpan.'));
      },
    });
  }

  protected loadProducts(): void {
    this.loadingProducts.set(true);
    this.api.getProducts({
      page: this.productPage(),
      limit: this.productPageSize,
      search: this.productSearch(),
      sortBy: this.productSortBy(),
      sortOrder: this.productSortOrder(),
      productType: this.productType,
    }).subscribe({
      next: (response: PageResponse<Product>) => {
        this.products.set(response.data);
        this.productTotal.set(response.pagination.total);
        this.loadingProducts.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Daftar produk gagal dimuat.'),
    });
  }

  protected loadProductDataQuality(): void {
    this.loadingProductDataQuality.set(true);
    this.dataQualityApi.list().subscribe({
      next: (report) => {
        this.productDataQuality.set(report);
        this.loadingProductDataQuality.set(false);
      },
      error: (error: unknown) => {
        this.loadingProductDataQuality.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Pemeriksaan kelengkapan katalog gagal dimuat.'));
      },
    });
  }

  protected missingProductFields(fields: string[]): string {
    const labels: Record<string, string> = { image: 'foto', category: 'kategori', description: 'deskripsi', unit: 'satuan' };
    return fields.map((field) => labels[field] ?? field).join(', ');
  }

  protected applySavedView(configuration: SavedViewConfiguration): void {
    const filters = parseProductViewConfiguration(configuration);
    this.productSearch.set(filters.search); this.productSortBy.set(filters.sortBy); this.productSortOrder.set(filters.sortOrder);
    this.productPage.set(1);
    this.loadProducts();
  }
  protected searchProducts(search: string): void {
    this.productSearch.set(search);
    this.productPage.set(1);
    this.loadProducts();
  }

  protected manageBarcodeAliases(product: Product): void {
    this.barcodeAliasProduct.set(product);
    this.barcodeAliases.set([]);
    this.loadingBarcodeAliases.set(true);
    this.api.getProductBarcodeAliases(product.id).subscribe({
      next: (aliases) => {
        this.barcodeAliases.set(aliases);
        this.loadingBarcodeAliases.set(false);
      },
      error: (error: unknown) => {
        this.loadingBarcodeAliases.set(false);
        this.setError(error, 'Barcode alternatif gagal dimuat.');
      },
    });
  }

  protected updateBarcodeAliasDraft(field: 'barcode' | 'label', value: string): void {
    this.barcodeAliasDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected saveBarcodeAlias(): void {
    const product = this.barcodeAliasProduct();
    const draft = this.barcodeAliasDraft();
    if (!product || !draft.barcode.trim() || this.savingBarcodeAlias()) return;
    this.savingBarcodeAlias.set(true);
    this.api.createProductBarcodeAlias(product.id, {
      barcode: draft.barcode.trim(),
      ...(draft.label.trim() ? { label: draft.label.trim() } : {}),
    }).subscribe({
      next: (alias) => {
        this.barcodeAliases.update((aliases) => [...aliases, alias].sort((a, b) => a.barcode.localeCompare(b.barcode)));
        this.barcodeAliasDraft.set({ barcode: '', label: '' });
        this.savingBarcodeAlias.set(false);
        this.successMessage.set('Barcode alternatif berhasil ditambahkan.');
      },
      error: (error: unknown) => {
        this.savingBarcodeAlias.set(false);
        this.setError(error, 'Barcode alternatif gagal disimpan.');
      },
    });
  }

  protected removeBarcodeAlias(alias: ProductBarcodeAlias): void {
    const product = this.barcodeAliasProduct();
    if (!product) return;
    this.api.deactivateProductBarcodeAlias(product.id, alias.id).subscribe({
      next: () => {
        this.barcodeAliases.update((aliases) => aliases.filter((item) => item.id !== alias.id));
        this.successMessage.set('Barcode alternatif dinonaktifkan.');
      },
      error: (error: unknown) => this.setError(error, 'Barcode alternatif gagal dinonaktifkan.'),
    });
  }

  protected closeBarcodeAliases(): void {
    this.barcodeAliasProduct.set(null);
    this.barcodeAliases.set([]);
    this.barcodeAliasDraft.set({ barcode: '', label: '' });
  }

  protected setProductPage(page: number): void {
    if (page < 1 || page > this.productPageCount() || page === this.productPage()) return;
    this.productPage.set(page);
    this.loadProducts();
  }

  protected sortProducts(field: string): void {
    this.productSortOrder.set(
      this.productSortBy() === field && this.productSortOrder() === 'asc' ? 'desc' : 'asc',
    );
    this.productSortBy.set(field);
    this.productPage.set(1);
    this.loadProducts();
  }

  protected productPageCount(): number {
    return Math.max(1, Math.ceil(this.productTotal() / this.productPageSize));
  }

  protected printProductLabel(product: Product): void {
    try {
      const code = product.barcode?.trim() || product.sku;
      printBarcodeLabels([{
        title: product.name,
        code,
        detail: `${product.sku} · ${product.barcode ? `Barcode ${product.barcode}` : 'SKU'}`
      }]);
    } catch (error) {
      this.setError(error, 'Label barcode produk gagal dicetak.');
    }
  }

  protected editProduct(product: Product): void {
    this.clearSelectedImage();
    this.editingProductId.set(product.id);
    this.productUnitConversions.set(product.unitConversions ?? []);
    this.productForm.set({
      name: product.name,
      sku: product.sku,
      category: product.category ?? '',
      categoryId: product.categoryId ?? '',
      categorySearch: product.category ?? '',
      parentProductId: product.parentProductId ?? '',
      variantAttributesJson: JSON.stringify(product.variantAttributes ?? {}, null, 2),
      vendorId: product.vendorId ?? '',
      vendorSearch: product.vendorName ?? '',
      barcode: product.barcode ?? '',
      brand: product.brand ?? '',
      description: product.description ?? '',
      warrantyDays: product.warrantyDays ?? 0,
      shippingWeightKg: Number(product.shippingWeightKg ?? 0),
      salePrice: product.salePrice,
      costPrice: product.costPrice ?? null,
      stock: product.stock,
      minStock: product.minStock ?? 0,
      unit: product.unit,
      active: product.active,
    });
    this.productImagePreview.set(product.imageUrl ?? null);
    this.loadCategories(product.category ?? '', true);
    this.loadVendors(product.vendorName ?? '', true);
    this.errorMessage.set('');
    this.successMessage.set('');
    document
      .getElementById('product-form')
      ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  protected resetProductForm(): void {
    this.productForm.set(emptyProduct());
    this.editingProductId.set(null);
    this.productUnitConversions.set([]);
    this.unitConversionDraft.set({ unitName: '', baseQuantity: 1 });
    this.clearSelectedImage();
    this.productImagePreview.set(null);
  }

  protected loadUnitConversions(productId: string): void {
    this.unitConversionApi.list(productId).subscribe({
      next: (rows) => this.productUnitConversions.set(rows),
      error: (error: unknown) => this.setError(error, 'Konversi unit gagal dimuat.'),
    });
  }

  protected updateUnitConversionDraft<K extends 'unitName' | 'baseQuantity'>(
    field: K,
    value: { unitName: string; baseQuantity: number }[K],
  ): void {
    this.unitConversionDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected saveUnitConversion(): void {
    const productId = this.editingProductId();
    const draft = this.unitConversionDraft();
    if (!productId || !draft.unitName.trim() || !Number.isInteger(draft.baseQuantity) || draft.baseQuantity < 2) return;
    this.savingUnitConversion.set(true);
    this.unitConversionApi.create(productId, { unitName: draft.unitName.trim(), baseQuantity: draft.baseQuantity }).subscribe({
      next: () => {
        this.unitConversionDraft.set({ unitName: '', baseQuantity: 1 });
        this.loadUnitConversions(productId);
        this.savingUnitConversion.set(false);
        this.successMessage.set('Konversi unit berhasil ditambahkan.');
      },
      error: (error: unknown) => {
        this.savingUnitConversion.set(false);
        this.setError(error, 'Konversi unit gagal disimpan.');
      },
    });
  }

  protected removeUnitConversion(conversion: ProductUnitConversion): void {
    const productId = this.editingProductId();
    if (!productId || !window.confirm(`Hapus konversi ${conversion.unitName}?`)) return;
    this.unitConversionApi.deactivate(productId, conversion.id).subscribe({
      next: () => this.loadUnitConversions(productId),
      error: (error: unknown) => this.setError(error, 'Konversi unit gagal dihapus.'),
    });
  }

  protected searchCategories(search: string): void {
    this.updateProductField('categorySearch', search);
    this.updateProductField('categoryId', '');
    this.loadCategories(search);
  }

  protected searchVendors(search: string): void {
    this.updateProductField('vendorSearch', search);
    this.updateProductField('vendorId', '');
    this.loadVendors(search);
  }

  protected setCategoryId(id: string): void {
    this.updateProductField('categoryId', id);
    const category = this.categories().find((item) => item.id === id);
    if (category) this.updateProductField('category', category.name);
  }

  protected availableVariantParents(): Product[] {
    const editingId = this.editingProductId();
    return this.parentProducts().filter((product) =>
      product.id !== editingId && !product.parentProductId,
    );
  }

  protected variantSummary(product: Product): string {
    return Object.entries(product.variantAttributes ?? {})
      .map(([key, value]) => `${key}: ${value}`)
      .join(' · ');
  }

  protected loadParentProducts(): void {
    if (this.parentProducts().length || this.loadingParentProducts()) return;
    this.loadingParentProducts.set(true);
    this.api.getProducts({ page: 1, limit: 100, sortBy: 'name', sortOrder: 'asc', productType: 'product' }).subscribe({
      next: (result) => {
        this.parentProducts.set(result.data);
        this.loadingParentProducts.set(false);
      },
      error: (error: unknown) => {
        this.loadingParentProducts.set(false);
        this.fail(error, 'Daftar produk induk varian gagal dimuat.');
      },
    });
  }

  protected setVendorId(id: string): void {
    this.updateProductField('vendorId', id);
  }

  private loadCategories(search: string, includeCurrentInactive = false): void {
    this.categoriesRepository.getProductCategories({
      page: 1,
      limit: 5,
      search,
      includeInactive: includeCurrentInactive,
    }).subscribe({
      next: (result) => this.categories.set(result.data.filter((category) =>
        category.active || (includeCurrentInactive && category.id === this.productForm().categoryId),
      )),
      error: (error: unknown) => this.setError(error, 'Daftar kategori gagal dimuat.'),
    });
  }

  private loadVendors(search: string, includeCurrentInactive = false): void {
    this.vendorsRepository.getVendors({
      page: 1,
      limit: 5,
      search,
      activeOnly: !includeCurrentInactive,
    }).subscribe({
      next: (result) => this.vendors.set(result.data.filter((vendor) =>
        vendor.active || (includeCurrentInactive && vendor.id === this.productForm().vendorId),
      )),
      error: (error: unknown) => this.setError(error, 'Daftar vendor gagal dimuat.'),
    });
  }

  protected deactivateProduct(product: Product): void {
    if (!window.confirm(`Nonaktifkan produk "${product.name}"? Produk tidak dapat dijual lagi.`))
      return;

    this.deactivatingProductId.set(product.id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.api.deleteProduct(product.id).subscribe({
      next: () => {
        this.productPage.set(1);
        this.loadProducts();
        this.loadProductDataQuality();
        if (this.editingProductId() === product.id) this.resetProductForm();
        this.deactivatingProductId.set(null);
        this.successMessage.set(`Produk ${product.name} berhasil dinonaktifkan.`);
      },
      error: (error: unknown) => {
        this.setError(error, 'Produk gagal dinonaktifkan.');
        this.deactivatingProductId.set(null);
      },
    });
  }

  protected onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) {
      this.clearSelectedImage();
      this.restoreProductImagePreview();
      return;
    }

    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      this.errorMessage.set('Gambar harus JPEG atau PNG dan berukuran maksimal 5 MiB.');
      input.value = '';
      this.clearSelectedImage();
      this.restoreProductImagePreview();
      return;
    }

    this.errorMessage.set('');
    this.revokeSelectedImageObjectUrl();
    const previewUrl = URL.createObjectURL(file);
    this.selectedImageObjectUrl.set(previewUrl);
    this.productImagePreview.set(previewUrl);
    this.selectedImage.set(file);
  }

  protected productImage(path: string | null): string | null {
    if (!path) return null;
    return /^(https?:|blob:|data:)/i.test(path) ? path : path.startsWith('/') ? path : `/${path}`;
  }

  protected saveProduct(): void {
    const form = this.productForm();
    if (this.productType === 'variant' && !form.parentProductId) {
      this.errorMessage.set('Pilih produk induk untuk membuat product variant.');
      return;
    }
    let variantAttributes: Record<string, string>;
    try {
      const parsed: unknown = JSON.parse(form.variantAttributesJson || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Atribut harus berupa objek JSON.');
      }
      const entries = Object.entries(parsed as Record<string, unknown>);
      if (entries.length > 20) throw new Error('Maksimal 20 atribut varian dapat disimpan.');
      variantAttributes = {};
      for (const [key, value] of entries) {
        if (!/^[a-zA-Z0-9_-]{1,30}$/.test(key) ||
            typeof value !== 'string' ||
            !value.trim() ||
            value.trim().length > 80) {
          throw new Error('Nama atribut harus valid dan nilai berupa teks hingga 80 karakter.');
        }
        variantAttributes[key] = value.trim();
      }
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Format atribut varian harus berupa JSON yang valid.');
      return;
    }
    if (!form.parentProductId && Object.keys(variantAttributes).length) {
      this.errorMessage.set('Pilih produk induk sebelum mengisi atribut varian.');
      return;
    }
    if (
      form.salePrice === null ||
      form.costPrice === null ||
      form.stock === null ||
      form.minStock === null ||
      !Number.isSafeInteger(form.warrantyDays) ||
      form.warrantyDays < 0 ||
      form.warrantyDays > 3650 ||
      !Number.isSafeInteger(form.salePrice) ||
      !Number.isSafeInteger(form.costPrice) ||
      !Number.isSafeInteger(form.stock) ||
      !Number.isSafeInteger(form.minStock) ||
      form.minStock < 0 ||
      !Number.isFinite(form.shippingWeightKg) || form.shippingWeightKg < 0
    ) {
      this.errorMessage.set('Harga dan stok harus berupa bilangan bulat yang valid.');
      return;
    }

    const request: ProductRequest = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      category: form.category.trim(),
      categoryId: form.categoryId || null,
      vendorId: form.vendorId || null,
      barcode: form.barcode.trim() || null,
      brand: form.brand.trim() || null,
      description: form.description.trim() || null,
      warrantyDays: form.warrantyDays,
      shippingWeightKg: form.shippingWeightKg,
      parentProductId: this.productType === 'variant' ? form.parentProductId : null,
      variantAttributes: this.productType === 'variant' ? variantAttributes : {},
      unit: form.unit.trim(),
      salePrice: form.salePrice,
      costPrice: form.costPrice,
      stock: form.stock,
      minStock: form.minStock,
      active: form.active,
    };

    this.savingProduct.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    const id = this.editingProductId();
    const existingProduct = id ? this.products().find((product) => product.id === id) : undefined;
    if (id && !existingProduct) {
      this.savingProduct.set(false);
      this.errorMessage.set('Produk yang diubah tidak ditemukan. Segarkan daftar produk.');
      return;
    }

    const { stock, ...productFields } = request;
    const saveRequest =
      id && existingProduct
        ? this.api.updateProduct(id, productFields).pipe(
            switchMap((updatedProduct) => {
              const adjustment = stock - existingProduct.stock;
              return adjustment ? this.api.changeProductStock(id, adjustment) : of(updatedProduct);
            }),
          )
        : this.api.createProduct(request);

    saveRequest.subscribe({
      next: (product) => {
        this.parentProducts.update((current) => {
          const withoutProduct = current.filter((candidate) => candidate.id !== product.id);
          return product.parentProductId ? withoutProduct : [product, ...withoutProduct];
        });
        const image = this.selectedImage();
        if (image) {
          this.api.uploadProductImage(product.id, image).subscribe({
            next: () =>
              this.productSaved(
                id ? 'Produk berhasil diperbarui.' : 'Produk berhasil ditambahkan.',
              ),
            error: (error: unknown) => {
              this.savingProduct.set(false);
              this.successMessage.set('Data produk tersimpan, tetapi gambar gagal diunggah.');
              this.setError(error, 'Silakan coba unggah gambar kembali.');
              this.loadProducts();
            },
          });
          return;
        }
        this.productSaved(id ? 'Produk berhasil diperbarui.' : 'Produk berhasil ditambahkan.');
      },
      error: (error: unknown) => {
        this.fail(error, 'Produk gagal disimpan.');
        if (id) this.loadProducts();
      },
    });
  }

  protected importProducts(rows: SpreadsheetRecord[]): void {
    this.importingProducts.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    const skus = rows.map((row) => String(row['sku'] ?? '').trim());
    this.api.previewProductImport(skus).subscribe({
      next: (preview) => {
        if (preview.existingSkus.length) {
          this.importingProducts.set(false);
          const names = preview.existingSkus.slice(0, 10).map((item) => item.sku).join(', ');
          this.errorMessage.set(`Impor dibatalkan sebelum menyimpan: SKU sudah ada (${names}${preview.existingSkus.length > 10 ? ', …' : ''}).`);
          return;
        }
        this.createProductsFromImport(rows);
      },
      error: (error: unknown) => {
        this.importingProducts.set(false);
        this.fail(error, 'Pemeriksaan duplikasi SKU gagal; tidak ada produk yang disimpan.');
      },
    });
  }

  private createProductsFromImport(rows: SpreadsheetRecord[]): void {
    importSpreadsheetRows(rows, (row) => {
      const salePrice = productInteger(row['salePrice'], 'Harga jual');
      const costPrice = productInteger(row['costPrice'], 'Harga modal');
      const stock = productInteger(row['stock'], 'Stok awal');
      const minStock = productInteger(row['minStock'], 'Stok minimum');
      const warrantyDays = row['warrantyDays'] == null || row['warrantyDays'] === ''
        ? 0
        : productInteger(row['warrantyDays'], 'Garansi (hari)');
      if (salePrice < 0 || costPrice < 0 || stock < 0 || minStock < 0) {
        throw new Error('Harga dan stok tidak boleh bernilai negatif.');
      }
      if (warrantyDays < 0 || warrantyDays > 3650) {
        throw new Error('Garansi harus 0 sampai 3650 hari.');
      }
      return this.api.createProduct({
        name: String(row['name'] ?? '').trim(),
        sku: String(row['sku'] ?? '').trim(),
        category: String(row['category'] ?? '').trim(),
        categoryId: null,
        vendorId: null,
        barcode: optionalText(row['barcode']),
        brand: optionalText(row['brand']),
        description: optionalText(row['description']),
        warrantyDays,
        parentProductId: null,
        variantAttributes: {},
        unit: String(row['unit'] ?? '').trim(),
        salePrice,
        costPrice,
        stock,
        minStock,
        active: true,
      });
    }).subscribe({
      next: (result) => {
        this.importingProducts.set(false);
        this.productPage.set(1);
        this.loadProducts();
        this.loadProductDataQuality();
        if (result.failed) {
          this.errorMessage.set(`Impor produk selesai: ${result.created} berhasil, ${result.failed} gagal. ${result.failures.slice(0, 3).join(' ')}`);
        } else {
          this.successMessage.set(`${result.created} produk berhasil diimpor.`);
        }
      },
      error: (error: unknown) => {
        this.importingProducts.set(false);
        this.fail(error, 'Impor produk gagal.');
      },
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/login']),
      error: () => void this.router.navigate(['/login']),
    });
  }

  protected dismissError(): void {
    this.errorMessage.set('');
  }

  protected dismissSuccess(): void {
    this.successMessage.set('');
  }

  private productSaved(message: string): void {
    this.savingProduct.set(false);
    this.successMessage.set(message);
    this.resetProductForm();
    this.productPage.set(1);
    this.loadProducts();
    this.loadProductDataQuality();
  }

  private clearSelectedImage(): void {
    this.revokeSelectedImageObjectUrl();
    this.selectedImage.set(null);
  }

  private revokeSelectedImageObjectUrl(): void {
    const url = this.selectedImageObjectUrl();
    if (url) URL.revokeObjectURL(url);
    this.selectedImageObjectUrl.set(null);
  }

  private restoreProductImagePreview(): void {
    const id = this.editingProductId();
    const product = id ? this.products().find((item) => item.id === id) : undefined;
    this.productImagePreview.set(product?.imageUrl ?? null);
  }

  private fail(error: unknown, fallback: string): void {
    this.setError(error, fallback);
    this.savingProduct.set(false);
    this.loadingProducts.set(false);
  }

  private setError(error: unknown, fallback: string): void {
    this.errorMessage.set(apiErrorMessage(error, fallback));
  }
}

function optionalText(value: unknown): string | null {
  const text = String(value ?? '').trim();
  return text || null;
}

function productInteger(value: unknown, label: string): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new Error(`${label} harus bilangan bulat yang valid.`);
  return result;
}
