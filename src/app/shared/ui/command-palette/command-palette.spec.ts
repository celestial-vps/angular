import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { NavigationMenuApiService } from '../../../core/data-access/navigation-menu-api.service';
import { CommandPalette } from './command-palette';
import { CommandPaletteService } from './command-palette.service';

describe('CommandPalette', () => {
  const navigateByUrl = vi.fn().mockResolvedValue(true);

  function setup(role = 'admin') {
    navigateByUrl.mockClear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user: signal({ id: 1, name: 'A', email: 'a@x.id', role }) } },
        { provide: Router, useValue: { navigateByUrl } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(CommandPalette);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement, palette: TestBed.inject(CommandPaletteService) };
  }
  const press = (key: string, init: KeyboardEventInit = {}) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));

  it('stays closed until Ctrl+K and closes on Escape', async () => {
    const { fixture, element, palette } = setup();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    press('k', { ctrlKey: true });
    fixture.detectChanges();
    expect(palette.isOpen()).toBe(true);
    expect(element.querySelector('[role="dialog"]')).not.toBeNull();
    press('Escape');
    fixture.detectChanges();
    expect(palette.isOpen()).toBe(false);
  });

  it('filters entries as the user types and opens the highlighted one on Enter', () => {
    const { fixture, element, palette } = setup();
    palette.open();
    fixture.detectChanges();
    const input = element.querySelector<HTMLInputElement>('input')!;
    input.value = 'replenishment';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelectorAll('[role="option"]').length).toBe(1);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(navigateByUrl).toHaveBeenCalledWith('/admin/inventory-replenishment');
    expect(palette.isOpen()).toBe(false);
  });

  it('shows an empty state when nothing matches', () => {
    const { fixture, element, palette } = setup();
    palette.open();
    fixture.detectChanges();
    const input = element.querySelector<HTMLInputElement>('input')!;
    input.value = 'zzzzqqqq';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.textContent).toContain('Tidak ada menu yang cocok.');
  });
});
