import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrisApiService } from '../../../../core/data-access/hris-api.service';
import { HrisGovernanceApiService, HrisRecruitmentOffer } from '../../../../core/data-access/hris-governance-api.service';
import { NavigationMenuApiService } from '../../../../core/data-access/navigation-menu-api.service';
import { RecruitmentOffersPage, parseTemplateFields, renderOfferBody } from './recruitment-offers-page';

const pendingOffer: HrisRecruitmentOffer = {
  id: 'offer-1', candidate_id: 'cand-1', candidate_name: 'Sari', candidate_email: 'sari@example.com', template_id: 't1', template_name: 'Staf Toko',
  offer_data: { gaji: '5000000' }, status: 'pending_approval', requested_by: 'u1', requested_by_name: 'Rina', decided_by: null, decided_by_name: null,
  decision_note: null, created_at: '2026-12-20T03:00:00Z', updated_at: '2026-12-20T03:00:00Z',
};

describe('RecruitmentOffersPage', { timeout: 20_000 }, () => {
  async function setup() {
    TestBed.resetTestingModule();
    const governance = {
      offerTemplates: vi.fn(() => of([{ id: 't1', code: 'STAF', name: 'Staf Toko', body: 'Gaji Anda {{gaji}} per bulan.', fields: ['gaji'], active: true }])),
      offers: vi.fn(() => of([pendingOffer])),
      createOffer: vi.fn(() => of({})),
      decideOffer: vi.fn(() => of({})),
      saveOfferTemplate: vi.fn(() => of({})),
    };
    const hris = { getCandidates: vi.fn(() => of({ data: [{ id: 'cand-1', fullName: 'Sari', email: 'sari@example.com', stage: 'offer' }], pagination: { page: 1, limit: 100, total: 1 } })) };
    await TestBed.configureTestingModule({
      imports: [RecruitmentOffersPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: signal({ name: 'Admin', role: 'admin' }), permissions: signal([]), loadPermissions: () => of([]), logout: () => of(undefined) } },
        { provide: NavigationMenuApiService, useValue: { getMyMenus: () => of([]) } },
        { provide: HrisGovernanceApiService, useValue: governance },
        { provide: HrisApiService, useValue: hris },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(RecruitmentOffersPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, governance, element: fixture.nativeElement as HTMLElement };
  }
  const select = (element: HTMLElement, name: string, value: string) => {
    const field = element.querySelector(`select[name="${name}"]`) as HTMLSelectElement;
    field.value = value;
    field.dispatchEvent(new Event('change'));
  };
  const button = (element: HTMLElement, label: string) =>
    ([...element.querySelectorAll('button')] as HTMLButtonElement[]).find((item) => item.textContent?.trim() === label)!;

  it('parses template fields and fills the letter preview', () => {
    expect(parseTemplateFields('jabatan, gaji,\n gaji ,')).toEqual(['jabatan', 'gaji']);
    expect(renderOfferBody('Jabatan {{jabatan}}, gaji {{ gaji }}', { gaji: '5 jt' })).toBe('Jabatan {{jabatan}}, gaji 5 jt');
  });

  it('lists pending offers and approves one with the note', async () => {
    const { fixture, governance, element } = await setup();
    expect(governance.offers).toHaveBeenCalledWith('pending_approval');
    expect(element.textContent).toContain('Sari');
    const note = element.querySelector('input[aria-label="Catatan keputusan"]') as HTMLInputElement;
    note.value = 'Sesuai anggaran';
    note.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button(element, 'Setujui').click();
    expect(governance.decideOffer).toHaveBeenCalledWith('offer-1', 'approved', 'Sesuai anggaran');
  });

  it('requires every template field before submitting an offer', async () => {
    const { fixture, governance, element } = await setup();
    select(element, 'offerCandidate', 'cand-1');
    select(element, 'offerTemplate', 't1');
    fixture.detectChanges();
    await fixture.whenStable();
    button(element, 'Ajukan untuk persetujuan').click();
    expect(governance.createOffer).not.toHaveBeenCalled();
    const salary = element.querySelector('input[data-offer-field="gaji"]') as HTMLInputElement;
    salary.value = '5000000';
    salary.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelector('.offer-preview')?.textContent).toContain('Gaji Anda 5000000 per bulan.');
    button(element, 'Ajukan untuk persetujuan').click();
    expect(governance.createOffer).toHaveBeenCalledWith({ candidateId: 'cand-1', templateId: 't1', offerData: { gaji: '5000000' } });
  });
});
