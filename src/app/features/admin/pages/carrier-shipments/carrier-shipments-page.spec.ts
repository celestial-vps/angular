import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryWorkflowApiService } from '../../../../core/data-access/inventory-workflow-api.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { StoreShippingApiService } from '../../../../core/data-access/store-shipping-api.service';
import { FulfillmentOrder } from '../../domain/models/inventory-workflow.models';
import { CarrierShipmentsPage, splitShipments } from './carrier-shipments-page';

const shipment = (overrides: Record<string, unknown>) => ({
  id: 's1', carrier: 'Kurir Toko', trackingNumber: 'LOC-1', status: 'shipped', shippedAt: '2026-12-20T03:00:00Z', deliveredAt: null,
  carrierProvider: null, providerShipmentId: null, providerTrackingId: null,
  items: [{ id: 'l1', saleItemId: 'si1', quantity: '2', saleItem: { id: 'si1', name: 'Kopi Bubuk', quantity: 2 } }],
  ...overrides,
});
const order = (shipments: unknown[]): FulfillmentOrder => ({
  id: 'o1', saleId: 'sale-1', fulfillmentType: 'delivery', pickupLocation: null, pickupWindowStart: null, pickupWindowEnd: null, status: 'shipped',
  recipientName: 'Budi', deliveryAddress: 'Jl. Merdeka 1', carrier: null, trackingNumber: null, shipments,
  sale: { items: [{ id: 'si1', productName: 'Kopi Bubuk', unitPrice: '25000.00' }], customer: { id: 'c1', name: 'Budi', phone: '0812' } },
} as unknown as FulfillmentOrder);

describe('CarrierShipmentsPage', { timeout: 20_000 }, () => {
  async function setup(orders: FulfillmentOrder[]) {
    TestBed.resetTestingModule();
    const shipping = {
      quoteCarrierRates: vi.fn(() => of({ pricing: [
        { company: 'jne', courier_name: 'JNE', courier_service_name: 'Reguler', type: 'reg', price: 18000, duration: '2 - 3 hari' },
        { company: 'sicepat', courier_name: 'SiCepat', courier_service_name: 'Halu', type: 'halu', price: 12000, duration: '3 - 5 hari' },
      ] })),
      createCarrierShipment: vi.fn(() => of({ shipmentId: 'bs-1', trackingId: 'trk-1', trackingNumber: 'WB123', localShipmentId: 's1' })),
      trackCarrierShipment: vi.fn(() => of({ status: 'picked', history: [{ note: 'Paket diambil kurir', updated_at: '2026-12-21T02:00:00Z' }] })),
      cancelCarrierShipment: vi.fn(() => of({})),
    };
    const workflow = { getFulfillmentOrders: vi.fn(({ status }: { status: string }) => of({ data: status === 'shipped' ? orders : [], pagination: { page: 1, limit: 100, total: 0 } })) };
    await TestBed.configureTestingModule({
      imports: [CarrierShipmentsPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal({ name: 'Admin', role: 'admin' }), permissions: signal([]), loadPermissions: () => of([]), logout: () => of(undefined) } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
        { provide: StoreShippingApiService, useValue: shipping },
        { provide: InventoryWorkflowApiService, useValue: workflow },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CarrierShipmentsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, shipping, element: fixture.nativeElement as HTMLElement };
  }
  const button = (element: HTMLElement, label: string) =>
    ([...element.querySelectorAll('button')] as HTMLButtonElement[]).find((item) => item.textContent?.trim() === label)!;

  it('separates shipments waiting for a courier from those already booked', () => {
    const { unbooked, booked } = splitShipments([order([
      shipment({}), shipment({ id: 's2', carrierProvider: 'biteship', providerShipmentId: 'bs-2', providerTrackingId: 'trk-2' }),
      shipment({ id: 's3', status: 'delivered' }),
    ])]);
    expect(unbooked.map((row) => row.shipment.id)).toEqual(['s1']);
    expect(booked.map((row) => row.shipment.id)).toEqual(['s2']);
  });

  it('quotes courier rates cheapest first and rejects an invalid postal code', async () => {
    const { fixture, shipping, element } = await setup([]);
    button(element, 'Cek tarif').click();
    expect(shipping.quoteCarrierRates).not.toHaveBeenCalled();
    const inputs = element.querySelectorAll('input');
    (inputs[0] as HTMLInputElement).value = '40115';
    inputs[0].dispatchEvent(new Event('input'));
    const nameInput = element.querySelector('input[aria-label="Nama barang"]') as HTMLInputElement;
    nameInput.value = 'Kopi';
    nameInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button(element, 'Cek tarif').click();
    fixture.detectChanges();
    expect(shipping.quoteCarrierRates).toHaveBeenCalledWith({ postalCode: '40115', couriers: undefined, items: [{ name: 'Kopi', value: 0, quantity: 1, weightGrams: 1000 }] });
    const firstRateRow = element.querySelectorAll('section')[0].querySelectorAll('tbody')[1].querySelector('tr')!;
    expect(firstRateRow.textContent).toContain('SiCepat');
  });

  it('books a courier for a local shipment with the recipient and chosen rate', async () => {
    const { fixture, shipping, element } = await setup([order([shipment({})])]);
    button(element, 'Pesan kurir').click();
    fixture.detectChanges();
    const company = element.querySelector('input[name="bookCompany"]') as HTMLInputElement;
    company.value = 'JNE';
    company.dispatchEvent(new Event('input'));
    const type = element.querySelector('input[name="bookType"]') as HTMLInputElement;
    type.value = 'reg';
    type.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    ([...element.querySelectorAll('.carrier-form-row button')] as HTMLButtonElement[]).find((item) => item.textContent?.trim() === 'Pesan kurir')!.click();
    expect(shipping.createCarrierShipment).toHaveBeenCalledWith('s1', expect.objectContaining({
      destination_contact_name: 'Budi', destination_contact_phone: '0812', destination_address: 'Jl. Merdeka 1',
      courier_company: 'jne', courier_type: 'reg', delivery_type: 'now',
      items: [{ name: 'Kopi Bubuk', value: 25000, quantity: 2, weight: 1000 }],
    }));
  });

  it('tracks a booked shipment and shows the courier history', async () => {
    const { fixture, shipping, element } = await setup([order([shipment({ carrierProvider: 'biteship', providerShipmentId: 'bs-1', providerTrackingId: 'trk-1', trackingNumber: 'WB123' })])]);
    button(element, 'Lacak').click();
    fixture.detectChanges();
    expect(shipping.trackCarrierShipment).toHaveBeenCalledWith('trk-1');
    expect(element.textContent).toContain('Paket diambil kurir');
  });
});
