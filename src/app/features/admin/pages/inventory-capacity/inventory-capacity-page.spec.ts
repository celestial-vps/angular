import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InventoryApiService } from '../../../../core/data-access/inventory-api.service';
import { InventoryCapacityRow, InventoryPlanningApiService } from '../../../../core/data-access/inventory-planning-api.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { InventoryCapacityPage, capacityStatus } from './inventory-capacity-page';

const row = (overrides: Partial<InventoryCapacityRow>): InventoryCapacityRow => ({
  scope: 'warehouse', resourceId: 'w1', code: 'GD-1', name: 'Gudang Utama', warehouseId: 'w1', branchId: 'b1',
  capacityQuantity: 100, usedQuantity: 50, utilizationPercent: 50, alertThresholdPercent: 90, overCapacity: false, alert: false,
  ...overrides,
});
const rows = [
  row({}),
  row({ scope: 'bin', resourceId: 'bin-1', code: 'BIN-A', name: 'Rak A', usedQuantity: 120, utilizationPercent: 120, overCapacity: true, alert: true }),
  row({ scope: 'bin', resourceId: 'bin-2', code: 'BIN-B', name: 'Rak B', capacityQuantity: null, utilizationPercent: null }),
  row({ scope: 'bin', resourceId: 'bin-3', code: 'BIN-C', name: 'Rak C', usedQuantity: 95, utilizationPercent: 95, alert: true }),
];

describe('InventoryCapacityPage', { timeout: 20_000 }, () => {
  async function setup() {
    TestBed.resetTestingModule();
    const planning = {
      getCapacityReport: vi.fn(() => of({ data: rows, pagination: { page: 1, limit: 50, total: rows.length } })),
      updateCapacity: vi.fn(() => of({})),
    };
    await TestBed.configureTestingModule({
      imports: [InventoryCapacityPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal({ name: 'Admin', role: 'admin' }), permissions: signal([]), loadPermissions: () => of([]), logout: () => of(undefined) } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
        { provide: InventoryApiService, useValue: { getWarehouses: () => of([{ id: 'w1', code: 'GD-1', name: 'Gudang Utama', active: true, isPosDefault: true, locations: [] }]) } },
        { provide: InventoryPlanningApiService, useValue: planning },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(InventoryCapacityPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, planning, element: fixture.nativeElement as HTMLElement };
  }

  it('classifies rows by capacity status', () => {
    expect(rows.map(capacityStatus)).toEqual(['normal', 'over', 'unset', 'alert']);
  });

  it('loads the report and summarises over-capacity, alert and unset locations', async () => {
    const { planning, element } = await setup();
    expect(planning.getCapacityReport).toHaveBeenCalledWith({ page: 1, limit: 50, warehouseId: undefined });
    const text = element.textContent ?? '';
    expect(text).toContain('BIN-A');
    expect(text).toContain('Melebihi kapasitas');
    expect(text).toContain('Kapasitas belum diatur');
    expect(element.querySelectorAll('tbody tr').length).toBe(4);
    const cards = [...element.querySelectorAll('.capacity-card strong')].map((node) => node.textContent?.trim());
    expect(cards).toEqual(['1', '1', '1']);
  });

  it('saves a bin capacity and sends an empty capacity as no limit', async () => {
    const { fixture, planning, element } = await setup();
    const editButtons = () => [...element.querySelectorAll('tbody button')] as HTMLButtonElement[];
    editButtons()[2].click();
    fixture.detectChanges();
    await fixture.whenStable();
    editButtons().find((button) => button.textContent?.trim() === 'Simpan')!.click();
    expect(planning.updateCapacity).toHaveBeenCalledWith('bin', 'bin-2', { capacityQuantity: null, capacityAlertThreshold: 90 });
    expect(planning.getCapacityReport).toHaveBeenCalledTimes(2);
  });

  it('rejects an invalid capacity without calling the API', async () => {
    const { fixture, planning, element } = await setup();
    (element.querySelector('tbody button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = element.querySelector('.capacity-input') as HTMLInputElement;
    input.value = '-5';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    ([...element.querySelectorAll('tbody button')] as HTMLButtonElement[]).find((button) => button.textContent?.trim() === 'Simpan')!.click();
    expect(planning.updateCapacity).not.toHaveBeenCalled();
  });
});
