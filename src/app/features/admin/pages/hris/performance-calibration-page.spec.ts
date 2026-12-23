import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import { HrisGovernanceApiService, HrisPerformanceCalibration } from '../../../../core/data-access/hris-governance-api.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { PerformanceCalibrationPage, calibrationSummary, scoreChange } from './performance-calibration-page';

const calibration = (original: string, calibrated: string, id = 'c1'): HrisPerformanceCalibration => ({
  id, cycle_id: 'cycle-2', department: 'Toko', employee_id: 'e1', employee_code: 'EMP-1', employee_name: 'Andi', original_score: original,
  calibrated_score: calibrated, reason: 'Penyesuaian antar-atasan', calibrated_by: 'u1', calibrated_by_name: 'Rina', created_at: '2026-12-20T03:00:00Z',
});

describe('PerformanceCalibrationPage', { timeout: 20_000 }, () => {
  async function setup() {
    TestBed.resetTestingModule();
    const governance = {
      performanceCycles: vi.fn(() => of([
        { id: 'cycle-1', code: 'H1', name: 'Semester 1', status: 'closed' },
        { id: 'cycle-2', code: 'H2', name: 'Semester 2', status: 'calibration' },
      ])),
      calibrations: vi.fn(() => of([calibration('70.00', '75.50'), calibration('80.00', '78.00', 'c2')])),
      createCalibration: vi.fn(() => of({})),
    };
    const hris = { getEmployees: vi.fn(() => of({ data: [{ id: 'e1', employeeCode: 'EMP-1', fullName: 'Andi', department: 'Toko' }], pagination: { page: 1, limit: 50, total: 1 } })) };
    await TestBed.configureTestingModule({
      imports: [PerformanceCalibrationPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal({ name: 'Admin', role: 'admin' }), permissions: signal([]), loadPermissions: () => of([]), logout: () => of(undefined) } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
        { provide: HrisGovernanceApiService, useValue: governance },
        { provide: HrisApiService, useValue: hris },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(PerformanceCalibrationPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, governance, element: fixture.nativeElement as HTMLElement };
  }
  const setInput = (element: HTMLElement, name: string, value: string) => {
    const field = element.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    field.value = value;
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input'));
  };

  it('computes score changes and the cycle summary', () => {
    expect(scoreChange(calibration('70.00', '75.50'))).toBe(5.5);
    expect(calibrationSummary([calibration('70.00', '75.50'), calibration('80.00', '78.00')])).toEqual({ count: 2, averageChange: 1.75, raised: 1, lowered: 1 });
  });

  it('opens the cycle in calibration and lists its calibrations', async () => {
    const { governance, element } = await setup();
    expect(governance.calibrations).toHaveBeenCalledWith('cycle-2');
    expect(element.querySelectorAll('tbody tr').length).toBe(2);
    expect(element.querySelector('.calibration-up')?.textContent?.trim()).toBe('+5.5');
  });

  it('validates scores and saves a calibration with the employee department', async () => {
    const { fixture, governance, element } = await setup();
    setInput(element, 'calibrationEmployee', 'e1');
    setInput(element, 'originalScore', '70');
    setInput(element, 'calibratedScore', '120');
    setInput(element, 'calibrationReason', 'Konsisten dengan tim');
    fixture.detectChanges();
    const save = () => ([...element.querySelectorAll('button')] as HTMLButtonElement[]).find((item) => item.textContent?.trim() === 'Simpan kalibrasi')!.click();
    save();
    expect(governance.createCalibration).not.toHaveBeenCalled();
    setInput(element, 'calibratedScore', '74');
    fixture.detectChanges();
    save();
    expect(governance.createCalibration).toHaveBeenCalledWith({
      cycleId: 'cycle-2', employeeId: 'e1', department: 'Toko', originalScore: 70, calibratedScore: 74, reason: 'Konsisten dengan tim',
    });
  });
});
