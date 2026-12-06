import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { INVENTORY_LOSS_REPOSITORY } from '../../application/inventory-loss-repository.token';
import { RAW_MATERIAL_REPOSITORY } from '../../application/raw-material-repository.token';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { InventoryLossesPage } from './inventory-losses-page';

describe('InventoryLossesPage', () => {
  let fixture: ComponentFixture<InventoryLossesPage>;
  let erp: {
    getInventoryLosses: ReturnType<typeof vi.fn>;
    getRawMaterials: ReturnType<typeof vi.fn>;
    createInventoryLoss: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    erp = {
      getInventoryLosses: vi
        .fn()
        .mockReturnValue(of({ data: [], pagination: { page: 1, limit: 20, total: 0 } })),
      getRawMaterials: vi
        .fn()
        .mockReturnValue(of({ data: [], pagination: { page: 1, limit: 100, total: 0 } })),
      createInventoryLoss: vi.fn().mockReturnValue(of({})),
    };
    const product = {
      id: 'product-1',
      name: 'Kopi',
      sku: 'KOPI-1',
      category: 'Minuman',
      salePrice: 10000,
      stock: 5,
      unit: 'pcs',
      active: true,
    };
    await TestBed.configureTestingModule({
      imports: [InventoryLossesPage],
      providers: [
        provideRouter([]),
        { provide: INVENTORY_LOSS_REPOSITORY, useValue: erp },
        { provide: RAW_MATERIAL_REPOSITORY, useValue: erp },
        { provide: POS_REPOSITORY, useValue: { getProducts: () => of({ data: [product] }) } },
        {
          provide: AuthService,
          useValue: {
            user: signal({ name: 'Admin', role: 'admin' }),
            logout: () => of(undefined),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(InventoryLossesPage);
    fixture.detectChanges();
  });

  function setValue(selector: string, value: string, eventType = 'input'): void {
    const field = fixture.nativeElement.querySelector(selector) as
      HTMLInputElement | HTMLSelectElement;
    field.value = value;
    field.dispatchEvent(new Event(eventType, { bubbles: true }));
    fixture.detectChanges();
  }

  function submit(): void {
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  it('creates loss requests with only the selected inventory identifier', () => {
    setValue('#lossItem', 'product-1', 'change');
    setValue('#lossQuantity', '2');
    setValue('#lossReason', 'damaged', 'change');
    setValue('#lossDate', '2026-11-28');
    setValue('#lossNotes', 'Kemasan bocor');
    submit();

    expect(erp.createInventoryLoss).toHaveBeenCalledWith({
      inventoryType: 'product',
      productId: 'product-1',
      quantity: 2,
      reason: 'damaged',
      occurredAt: '2026-11-28',
      notes: 'Kemasan bocor',
    });
  });

  it('rejects fractional quantities for product losses', () => {
    setValue('#lossItem', 'product-1', 'change');
    setValue('#lossQuantity', '1.5');
    (fixture.nativeElement.querySelector('#lossQuantity') as HTMLInputElement).step = 'any';
    submit();

    expect(erp.createInventoryLoss).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain(
      'Jumlah produk harus berupa bilangan bulat.',
    );
  });
});
