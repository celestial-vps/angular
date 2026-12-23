import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../../../core/http/auth.interceptor';
import { SavedViewConfiguration } from '../../../core/data-access/saved-views-api.service';
import { SavedViewsBar } from './saved-views-bar';

@Component({
  imports: [SavedViewsBar],
  template: `<app-saved-views-bar resource="admin.test" [configuration]="config()" (applyView)="applied.push($event)" />`,
})
class Host {
  readonly config = signal<SavedViewConfiguration>({ search: 'abc' });
  readonly applied: SavedViewConfiguration[] = [];
}

const URL = '/api/v1/internal/saved-views';
const view = (id: string, name: string, extra: Record<string, unknown> = {}) =>
  ({ id, resource: 'admin.test', name, configuration: { search: name }, isDefault: false, ...extra });

describe('SavedViewsBar', () => {
  let http: HttpTestingController;

  function setup() {
    sessionStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return { fixture, host: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
  }
  afterEach(() => http.verify());

  it('lists only views of its own resource and applies the default view once on load', () => {
    const { fixture, host, element } = setup();
    http.expectOne(URL).flush({ message: 'Success', data: [view('1', 'Biasa'), view('2', 'Utama', { isDefault: true }), view('3', 'Lain', { resource: 'admin.other' })] });
    fixture.detectChanges();
    expect(Array.from(element.querySelectorAll('option')).map((option) => option.textContent?.trim())).toEqual(['Pilih tampilan', 'Biasa', '★ Utama']);
    expect(host.applied).toEqual([{ search: 'Utama' }]);
  });

  it('emits the stored configuration when a view is selected', () => {
    const { fixture, host, element } = setup();
    http.expectOne(URL).flush({ message: 'Success', data: [view('1', 'Biasa')] });
    fixture.detectChanges();
    const select = element.querySelector('select')!;
    select.value = select.options[1].value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(host.applied).toEqual([{ search: 'Biasa' }]);
  });

  it('saves the current page filters under the typed name', () => {
    const { fixture, element } = setup();
    http.expectOne(URL).flush({ message: 'Success', data: [] });
    fixture.detectChanges();
    const open = Array.from(element.querySelectorAll('button')).find((button) => button.textContent?.includes('Simpan filter'))!;
    open.click();
    fixture.detectChanges();
    const input = element.querySelector<HTMLInputElement>('input')!;
    input.value = 'Pencarian saya';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    Array.from(element.querySelectorAll('button')).find((button) => button.textContent?.trim() === 'Simpan')!.click();
    const request = http.expectOne(URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ resource: 'admin.test', name: 'Pencarian saya', isDefault: false, configuration: { search: 'abc' } });
    request.flush({ message: 'Success', data: view('9', 'Pencarian saya', { configuration: { search: 'abc' } }) });
    fixture.detectChanges();
    expect(element.textContent).toContain('Tampilan tersimpan.');
    expect(Array.from(element.querySelectorAll('option')).map((option) => option.textContent?.trim())).toContain('Pencarian saya');
  });

  it('deletes the selected view after confirmation', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { fixture, element } = setup();
    http.expectOne(URL).flush({ message: 'Success', data: [view('1', 'Biasa')] });
    fixture.detectChanges();
    const select = element.querySelector('select')!;
    select.value = select.options[1].value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    Array.from(element.querySelectorAll('button')).find((button) => button.textContent?.trim() === 'Hapus')!.click();
    const request = http.expectOne(`${URL}/1`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ message: 'Success', data: { deleted: true } });
    fixture.detectChanges();
    expect(element.querySelectorAll('option')).toHaveLength(1);
  });
});
