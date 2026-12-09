import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import { HrisPage as HrisComponent } from './hris-page';

describe('HrisPage', () => {
  it('renders recruitment data returned by the API', async () => {
    const opening = {
      id: '550e8400-e29b-41d4-a716-446655440001',
      title: 'Staff Gudang',
      department: 'Operasional',
      employmentType: 'permanent' as const,
      description: 'Lowongan demo.',
      status: 'open' as const,
      openingDate: '2026-11-06',
      closingDate: null,
    };

    await TestBed.configureTestingModule({
      imports: [HrisComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ section: 'recruitment' })) },
        },
        {
          provide: AuthService,
          useValue: {
            user: signal({ id: 'admin-id', name: 'Admin', email: 'admin@example.test', role: 'admin' }),
          },
        },
        {
          provide: HrisApiService,
          useValue: {
            getEmployees: () => of({ data: [], pagination: { page: 1, limit: 100, total: 0 } }),
            getShifts: () => of([]),
            getJobOpenings: () => of({ data: [opening], pagination: { page: 1, limit: 100, total: 1 } }),
            getCandidates: () => of({ data: [], pagination: { page: 1, limit: 100, total: 0 } }),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(HrisComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Staff Gudang');
  });
});
