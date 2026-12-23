import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { CustomerEngagementApiService } from '../../../../core/data-access/customer-engagement-api.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { PosApiService } from '../../../../core/data-access/pos-api.service';
import { ProductCompatibilitiesPage } from './product-compatibilities-page';

const product = (id: string, name: string) => ({ id, name, sku: `SKU-${id}`, category: 'Umum', salePrice: 1000, stock: 3, unit: 'pcs', active: true });

describe('ProductCompatibilitiesPage', () => {
  async function setup() {
    TestBed.resetTestingModule();
    const api = {
      listCompatibilities: vi.fn(() => of([{ id: 'pair-1', note: null, createdAt: '', productId: 'p2', name: 'Kabel', sku: 'SKU-p2', active: true, stock: 3 }])),
      addCompatibility: vi.fn(() => of({ id: 'pair-2' })),
      removeCompatibility: vi.fn(() => of({ deleted: true })),
    };
    const getProducts = vi.fn(() => of({ data: [product('p1', 'Charger'), product('p2', 'Kabel'), product('p3', 'Casing')], pagination: { page: 1, limit: 10, total: 3 } }));
    TestBed.configureTestingModule({
      imports: [ProductCompatibilitiesPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal({ id: 1, name: 'Admin', email: 'a@x.id', role: 'admin' }), permissions: signal([]), loadPermissions: () => of([]), logout: () => of(undefined) } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
        { provide: CustomerEngagementApiService, useValue: api },
        { provide: PosApiService, useValue: { getProducts } },
      ],
    });
    const fixture = TestBed.createComponent(ProductCompatibilitiesPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    const type = async (selector: string, value: string) => {
      fixture.detectChanges();
      await fixture.whenStable();
      const input = element.querySelector<HTMLInputElement>(selector)!;
      input.value = value; input.dispatchEvent(new Event('input')); fixture.detectChanges();
    };
    const submitSearch = () => {
      element.querySelector('form.pc-search')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };
    const button = (text: string) => Array.from(element.querySelectorAll('button')).find((item) => item.textContent?.trim() === text || item.querySelector('strong')?.textContent?.trim() === text)!;
    return { fixture, element, api, getProducts, type, button, submitSearch };
  }

  it('loads the pairs of the chosen product and hides it from the partner results', async () => {
    const { fixture, element, api, type, button, submitSearch } = await setup();
    await type('#pcBaseSearch', 'char');
    submitSearch(); fixture.detectChanges();
    button('Charger').click(); fixture.detectChanges();
    expect(api.listCompatibilities).toHaveBeenCalledWith('p1');
    expect(element.textContent).toContain('Kabel');

    await type('#pcPartnerSearch', 'ca');
    submitSearch(); fixture.detectChanges();
    const partnerNames = Array.from(element.querySelectorAll('[aria-label="Hasil pencarian produk pasangan"] strong')).map((item) => item.textContent);
    expect(partnerNames).toEqual(['Kabel', 'Casing']);
  });

  it('adds a new partner and offers to update the note of an existing one', async () => {
    const { fixture, element, api, type, button, submitSearch } = await setup();
    await type('#pcBaseSearch', 'char'); submitSearch(); fixture.detectChanges(); button('Charger').click(); fixture.detectChanges();
    await type('#pcPartnerSearch', 'ca'); submitSearch(); fixture.detectChanges();
    button('Kabel').click(); fixture.detectChanges();
    expect(element.textContent).toContain('Perbarui catatan');

    button('Ganti').click(); fixture.detectChanges();
    await type('#pcPartnerSearch', 'ca'); submitSearch(); fixture.detectChanges();
    button('Casing').click(); fixture.detectChanges();
    await type('#pcNote', ' ukuran 12 inci ');
    button('Tandai kompatibel').click(); fixture.detectChanges();
    expect(api.addCompatibility).toHaveBeenCalledWith({ productId: 'p1', compatibleProductId: 'p3', note: 'ukuran 12 inci' });
    expect(api.listCompatibilities).toHaveBeenCalledTimes(2);
  });

  it('requires a search term of at least two characters', async () => {
    const { fixture, element, getProducts, type, submitSearch } = await setup();
    await type('#pcBaseSearch', 'a');
    submitSearch(); fixture.detectChanges();
    expect(getProducts).not.toHaveBeenCalled();
    expect(element.textContent).toContain('minimal 2 karakter');
  });
});
