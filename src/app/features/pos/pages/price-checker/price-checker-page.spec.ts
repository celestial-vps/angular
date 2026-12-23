import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { PosOperationsApiService } from '../../../../core/data-access/pos-operations-api.service';
import { PriceCheckerPage } from './price-checker-page';

const MAIN = '550e8400-e29b-41d4-a716-446655440099';
const OTHER = '550e8400-e29b-41d4-a716-446655440098';
const item = (overrides: Record<string, unknown> = {}) => ({
  itemType: 'product', id: 'p1', sku: 'KOPI-01', barcode: '899000', name: 'Kopi Bubuk', unit: 'pcs', trackingMode: 'none',
  salePrice: '25000', availableByWarehouse: [
    { warehouseId: MAIN, warehouseCode: 'MAIN', warehouseName: 'Toko Utama', available: 0 },
    { warehouseId: OTHER, warehouseCode: 'GDG', warehouseName: 'Gudang Belakang', available: 7 },
  ], ...overrides,
});

describe('PriceCheckerPage', () => {
  async function setup(lookup: (code: string, warehouseId?: string) => unknown, quotes: unknown[] = []) {
    TestBed.resetTestingModule();
    const lookupScanCode = vi.fn(lookup);
    const quoteCurrentPrices = vi.fn(() => of(quotes));
    TestBed.configureTestingModule({
      imports: [PriceCheckerPage],
      providers: [
        provideRouter([]),
        { provide: InventoryApiService, useValue: {
          getPosWarehouses: () => of([
            { id: OTHER, code: 'GDG', name: 'Gudang Belakang', active: true, isPosDefault: false, locations: [] },
            { id: MAIN, code: 'MAIN', name: 'Toko Utama', active: true, isPosDefault: true, locations: [] },
          ]),
          lookupScanCode,
        } },
        { provide: PosOperationsApiService, useValue: { quoteCurrentPrices } },
      ],
    });
    const fixture = TestBed.createComponent(PriceCheckerPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const scan = async (code: string) => {
      const input = element.querySelector<HTMLInputElement>('#pckCode')!;
      input.value = code; input.dispatchEvent(new Event('input')); fixture.detectChanges();
      element.querySelector('form.pck-scan')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, element, scan, lookupScanCode, quoteCurrentPrices };
  }

  it('defaults to the POS warehouse and shows the price rule price with the normal price', async () => {
    const { element, scan, lookupScanCode, quoteCurrentPrices } = await setup(() => of(item()),
      [{ productId: 'p1', priceRuleId: 'r1', unitPrice: '22000', minimumQuantity: 1 }]);
    expect(element.querySelector<HTMLSelectElement>('select')?.value).toBe(MAIN);
    await scan(' 899000 ');
    expect(lookupScanCode).toHaveBeenCalledWith('899000', MAIN);
    expect(quoteCurrentPrices).toHaveBeenCalledWith({ productIds: ['p1'], warehouseId: MAIN, channel: 'in_store' });
    const text = element.querySelector('.pck-card')?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Kopi Bubuk');
    expect(text).toMatch(/Rp\s?22\.000/);
    expect(text).toMatch(/Harga normal Rp\s?25\.000/);
    expect(text).toContain('Stok habis di gudang ini');
    expect(text).toContain('Gudang Belakang: 7 pcs');
    expect(element.querySelector<HTMLInputElement>('#pckCode')?.value).toBe('');
  });

  it('ignores quantity-tier prices and falls back to the base price', async () => {
    const { element, scan } = await setup(() => of(item()),
      [{ productId: 'p1', priceRuleId: 'r2', unitPrice: '20000', minimumQuantity: 10 }]);
    await scan('899000');
    const text = element.querySelector('.pck-card')?.textContent ?? '';
    expect(text).toMatch(/Rp\s?25\.000/);
    expect(text).not.toContain('Harga normal');
  });

  it('does not quote raw materials and explains they are not sold', async () => {
    const { element, scan, quoteCurrentPrices } = await setup(() => of(item({ itemType: 'raw-material', salePrice: undefined })));
    await scan('BB-01');
    expect(quoteCurrentPrices).not.toHaveBeenCalled();
    expect(element.textContent).toContain('tidak dijual di kasir');
  });

  it('shows a not-found message when the code is unknown', async () => {
    const { element, scan } = await setup(() => throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Kode tidak ditemukan' } })));
    await scan('XXXX');
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Kode tidak ditemukan');
  });
});
