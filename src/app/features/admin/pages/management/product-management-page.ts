import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { PageResponse, Product, ProductRequest } from '../../../../shared/models/pos.models';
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
import { UiSpinner } from '../../../../shared/ui/spinner/ui-spinner';
import { apiErrorMessage } from '../../../../shared/utils/api-error-message';
import { formatMoney } from '../../../../shared/utils/format-money';

interface ProductForm {
  name: string;
  sku: string;
  category: string;
  categoryId: string;
  categorySearch: string;
  vendorId: string;
  vendorSearch: string;
  barcode: string;
  brand: string;
  description: string;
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
  vendorId: '',
  vendorSearch: '',
  barcode: '',
  brand: '',
  description: '',
  salePrice: null,
  costPrice: null,
  stock: 0,
  minStock: 0,
  unit: 'pcs',
  active: true,
});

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
    UiSpinner,
  ],
  selector: 'app-product-management-page',
  templateUrl: './product-management-page.html',
})
export class ProductManagementPage implements OnDestroy, OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(POS_REPOSITORY);
  private readonly categoriesRepository = inject(PRODUCT_CATEGORY_REPOSITORY);
  private readonly vendorsRepository = inject(VENDOR_REPOSITORY);
  private readonly router = inject(Router);
  protected readonly formatMoney = formatMoney;

  protected readonly products = signal<Product[]>([]);
  protected readonly categories = signal<ProductCategory[]>([]);
  protected readonly vendors = signal<Vendor[]>([]);
  protected readonly productForm = signal<ProductForm>(emptyProduct());
  protected readonly productSearch = signal('');
  protected readonly productPage = signal(1);
  protected readonly productPageSize = 5;
  protected readonly productTotal = signal(0);
  protected readonly productSortBy = signal('name');
  protected readonly productSortOrder = signal<'asc' | 'desc'>('asc');
  protected readonly editingProductId = signal<string | null>(null);
  protected readonly selectedImage = signal<File | null>(null);
  protected readonly productImagePreview = signal<string | null>(null);
  private readonly selectedImageObjectUrl = signal<string | null>(null);
  protected readonly loadingProducts = signal(false);
  protected readonly deactivatingProductId = signal<string | null>(null);
  protected readonly savingProduct = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  ngOnInit(): void {
    this.loadProducts();
    this.loadCategories('');
    this.loadVendors('');
  }

  ngOnDestroy(): void {
    this.revokeSelectedImageObjectUrl();
  }

  updateProductField<K extends keyof ProductForm>(field: K, value: ProductForm[K]): void {
    this.productForm.update((form) => ({ ...form, [field]: value }));
  }

  protected loadProducts(): void {
    this.loadingProducts.set(true);
    this.api.getProducts({
      page: this.productPage(),
      limit: this.productPageSize,
      search: this.productSearch(),
      sortBy: this.productSortBy(),
      sortOrder: this.productSortOrder(),
    }).subscribe({
      next: (response: PageResponse<Product>) => {
        this.products.set(response.data);
        this.productTotal.set(response.pagination.total);
        this.loadingProducts.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Daftar produk gagal dimuat.'),
    });
  }

  protected searchProducts(search: string): void {
    this.productSearch.set(search);
    this.productPage.set(1);
    this.loadProducts();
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

  protected editProduct(product: Product): void {
    this.clearSelectedImage();
    this.editingProductId.set(product.id);
    this.productForm.set({
      name: product.name,
      sku: product.sku,
      category: product.category ?? '',
      categoryId: product.categoryId ?? '',
      categorySearch: product.category ?? '',
      vendorId: product.vendorId ?? '',
      vendorSearch: product.vendorName ?? '',
      barcode: product.barcode ?? '',
      brand: product.brand ?? '',
      description: product.description ?? '',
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
    this.clearSelectedImage();
    this.productImagePreview.set(null);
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
    if (
      form.salePrice === null ||
      form.costPrice === null ||
      form.stock === null ||
      form.minStock === null ||
      !Number.isSafeInteger(form.salePrice) ||
      !Number.isSafeInteger(form.costPrice) ||
      !Number.isSafeInteger(form.stock) ||
      !Number.isSafeInteger(form.minStock) ||
      form.minStock < 0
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
