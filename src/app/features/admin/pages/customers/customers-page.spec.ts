import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { CUSTOMER_REPOSITORY } from '../../application/customer-repository.token';
import { POS_REPOSITORY } from '../../../pos/application/pos-repository.token';
import { SavedViewsApiService } from '../../../../core/data-access/saved-views-api.service';
import { CustomersPage } from './customers-page';

describe('CustomersPage', () => {
  it('requests server-side sorting by salesman name when the column is selected', async () => {
    const getCustomers = vi.fn(() => of({
      data: [{
        id: 'customer-1',
        name: 'Customer One',
        phone: '+628123456789',
        email: null,
        address: null,
        notes: null,
        salesmanId: 'salesman-1',
        salesmanName: 'Salesman One',
        active: true,
      }],
      pagination: { page: 1, limit: 5, total: 1 },
    }));
    await TestBed.configureTestingModule({
      imports: [CustomersPage],
      providers: [
        provideRouter([]),
        { provide: SavedViewsApiService, useValue: { list: () => of([]), save: vi.fn(), remove: vi.fn() } },
        {
          provide: AuthService,
          useValue: { user: signal(null), logout: () => of(undefined), loadPermissions: () => of([]), permissions: signal<string[]>([]) },
        },
        {
          provide: CUSTOMER_REPOSITORY,
          useValue: { getCustomers },
        },
        {
          provide: POS_REPOSITORY,
          useValue: {
            getSalesmen: () => of({
              data: [],
              pagination: { page: 1, limit: 5, total: 0 },
            }),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CustomersPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const salesmanSortButton = element.querySelector<HTMLButtonElement>(
      'thead th:nth-child(2) app-sort-header button',
    );

    expect(salesmanSortButton).not.toBeNull();
    salesmanSortButton!.click();

    expect(getCustomers).toHaveBeenLastCalledWith({
      page: 1,
      limit: 5,
      search: '',
      sortBy: 'salesmanName',
      sortOrder: 'asc',
    });
  });

  it('shows a customer image picker that accepts supported formats', async () => {
    await TestBed.configureTestingModule({
      imports: [CustomersPage],
      providers: [
        provideRouter([]),
        { provide: SavedViewsApiService, useValue: { list: () => of([]), save: vi.fn(), remove: vi.fn() } },
        {
          provide: AuthService,
          useValue: { user: signal(null), logout: () => of(undefined), loadPermissions: () => of([]), permissions: signal<string[]>([]) },
        },
        {
          provide: CUSTOMER_REPOSITORY,
          useValue: {
            getCustomers: () => of({
              data: [],
              pagination: { page: 1, limit: 5, total: 0 },
            }),
          },
        },
        {
          provide: POS_REPOSITORY,
          useValue: {
            getSalesmen: () => of({
              data: [],
              pagination: { page: 1, limit: 5, total: 0 },
            }),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CustomersPage);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const picker = element.querySelector<HTMLInputElement>('#customerImage');
    expect(picker?.type).toBe('file');
    expect(picker?.accept).toBe('image/jpeg,image/png,image/webp');
  });
});
