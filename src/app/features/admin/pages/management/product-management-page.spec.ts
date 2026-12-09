import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { authInterceptor } from '../../../../core/http/auth.interceptor';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { of } from 'rxjs';
import { Product } from '../../../../shared/models/pos.models';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { ProductManagementPage } from './product-management-page';
import { PRODUCT_CATEGORY_REPOSITORY } from '../../application/product-category-repository.token';
import { VENDOR_REPOSITORY } from '../../application/vendor-repository.token';

describe('ProductManagementPage', () => {
  let http: HttpTestingController;

  const sampleProduct = {
    id: '550e8400-e29b-41d4-a716-446655440011',
    name: 'Kopi Arabika',
    sku: 'KOPI-250',
    category: 'Minuman',
    warrantyDays: 180,
    salePrice: 25000,
    costPrice: 15000,
    stock: 12,
    minStock: 0,
    unit: 'pcs',
    active: true,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductManagementPage],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: POS_REPOSITORY, useExisting: PosApiService },
        {
          provide: PRODUCT_CATEGORY_REPOSITORY,
          useValue: { getProductCategories: () => of({ data: [], pagination: { page: 1, limit: 5, total: 0 } }) },
        },
        {
          provide: VENDOR_REPOSITORY,
          useValue: { getVendors: () => of({ data: [], pagination: { page: 1, limit: 5, total: 0 } }) },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  function render(products: Product[] = []): {
    fixture: ComponentFixture<ProductManagementPage>;
    element: HTMLElement;
  } {
    const fixture = TestBed.createComponent(ProductManagementPage);
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: '/api/v1/products?page=1&limit=5&sortBy=name&sortOrder=asc' }).flush({
      data: products,
      pagination: { page: 1, limit: 5, total: products.length },
    });
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('creates a product through its dedicated management page', () => {
    const { fixture, element } = render();
    fixture.componentInstance.updateProductField('name', 'Kopi Arabika');
    fixture.componentInstance.updateProductField('sku', 'KOPI-250');
    fixture.componentInstance.updateProductField('category', 'Minuman');
    fixture.componentInstance.updateProductField('parentProductId', '550e8400-e29b-41d4-a716-446655440099');
    fixture.componentInstance.updateProductField('variantAttributesJson', '{"ukuran":"M","warna":"Hitam"}');
    fixture.componentInstance.updateProductField('salePrice', 25000);
    fixture.componentInstance.updateProductField('costPrice', 15000);
    fixture.componentInstance.updateProductField('stock', 12);
    fixture.componentInstance.updateProductField('unit', 'pcs');
    fixture.detectChanges();

    element
      .querySelector<HTMLFormElement>('#product-form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const request = http.expectOne({ method: 'POST', url: '/api/v1/products' });
    expect(request.request.body).toEqual({
      name: 'Kopi Arabika',
      sku: 'KOPI-250',
      category: 'Minuman',
      categoryId: null,
      parentProductId: '550e8400-e29b-41d4-a716-446655440099',
      variantAttributes: { ukuran: 'M', warna: 'Hitam' },
      vendorId: null,
      barcode: null,
      brand: null,
      description: null,
      warrantyDays: 0,
      salePrice: 25000,
      costPrice: 15000,
      stock: 12,
      minStock: 0,
      unit: 'pcs',
      active: true,
    });
    request.flush({ message: 'Success', data: sampleProduct });
    http.expectOne({ method: 'GET', url: '/api/v1/products?page=1&limit=5&sortBy=name&sortOrder=asc' }).flush({
      data: [sampleProduct],
      pagination: { page: 1, limit: 5, total: 1 },
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('Produk berhasil ditambahkan.');
    expect(element.textContent).toContain('Kopi Arabika');
  });

  it('filters products by name, SKU, or category', () => {
    const secondProduct = { ...sampleProduct, id: 'different-id', name: 'Teh Hijau' };
    const { fixture, element } = render([sampleProduct, secondProduct]);
    const search = element.querySelector<HTMLInputElement>('input[type="search"]');

    expect(search).not.toBeNull();
    search!.value = 'hijau';
    search!.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    http.expectOne('/api/v1/products?page=1&limit=5&search=hijau&sortBy=name&sortOrder=asc').flush({
      data: [secondProduct],
      pagination: { page: 1, limit: 5, total: 1 },
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('Teh Hijau');
    expect(element.textContent).not.toContain('Kopi Arabika');
  });

  it('requests a server-side sort when a product column is selected', () => {
    const { fixture, element } = render([sampleProduct]);
    const sortButton = Array.from(
      element.querySelectorAll<HTMLButtonElement>('app-sort-header button'),
    ).find((button) => button.textContent?.includes('HARGA JUAL'));
    expect(sortButton).toBeDefined();

    sortButton!.click();
    fixture.detectChanges();

    const request = http.expectOne(
      (pending) =>
        pending.url === '/api/v1/products' &&
        pending.params.get('sortBy') === 'salePrice' &&
        pending.params.get('sortOrder') === 'asc',
    );
    request.flush({
      data: [sampleProduct],
      pagination: { page: 1, limit: 5, total: 1 },
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('Kopi Arabika');
  });

  it('deactivates an active product after confirmation', () => {
    const { fixture, element } = render([sampleProduct]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    element.querySelector<HTMLButtonElement>('.table-deactivate-button')?.click();

    const request = http.expectOne({
      method: 'DELETE',
      url: `/api/v1/products/${sampleProduct.id}`,
    });
    request.flush({ message: 'Success', data: { ...sampleProduct, active: false } });
    http.expectOne({ method: 'GET', url: '/api/v1/products?page=1&limit=5&sortBy=name&sortOrder=asc' }).flush({
      data: [],
      pagination: { page: 1, limit: 5, total: 0 },
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('Produk Kopi Arabika berhasil dinonaktifkan.');
    expect(element.textContent).toContain('0 produk');
  });

  it('updates product details and adjusts stock through separate API routes', () => {
    const { fixture, element } = render([sampleProduct]);
    element.querySelector<HTMLButtonElement>('.table-edit-button')?.click();
    fixture.detectChanges();
    fixture.componentInstance.updateProductField('name', 'Kopi Robusta');
    fixture.componentInstance.updateProductField('stock', 15);
    fixture.detectChanges();

    element
      .querySelector<HTMLFormElement>('#product-form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const updateRequest = http.expectOne({
      method: 'PATCH',
      url: `/api/v1/products/${sampleProduct.id}`,
    });
    expect(updateRequest.request.body).toEqual({
      name: 'Kopi Robusta',
      sku: sampleProduct.sku,
      category: sampleProduct.category,
      minStock: sampleProduct.minStock,
      categoryId: null,
      parentProductId: null,
      variantAttributes: {},
      vendorId: null,
      barcode: null,
      brand: null,
      description: null,
      warrantyDays: sampleProduct.warrantyDays,
      salePrice: sampleProduct.salePrice,
      costPrice: sampleProduct.costPrice,
      unit: sampleProduct.unit,
      active: sampleProduct.active,
    });
    updateRequest.flush({ ...sampleProduct, name: 'Kopi Robusta' });

    const stockRequest = http.expectOne({
      method: 'POST',
      url: `/api/v1/products/${sampleProduct.id}/stock`,
    });
    expect(stockRequest.request.body).toEqual({ adjustment: 3 });
    stockRequest.flush({ ...sampleProduct, name: 'Kopi Robusta', stock: 15 });

    http.expectOne({ method: 'GET', url: '/api/v1/products?page=1&limit=5&sortBy=name&sortOrder=asc' }).flush({
      data: [{ ...sampleProduct, name: 'Kopi Robusta', stock: 15 }],
      pagination: { page: 1, limit: 5, total: 1 },
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('Produk berhasil diperbarui.');
  });
});
