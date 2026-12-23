import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { HrisPolicyDocumentsApiService } from './hris-policy-documents-api.service';

describe('HrisPolicyDocumentsApiService', () => {
  let api: HrisPolicyDocumentsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    api = TestBed.inject(HrisPolicyDocumentsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('returns unwrapped rows for expense approval tiers', () => {
    let result: unknown;
    api.listExpenseApprovalTiers().subscribe((rows) => (result = rows));
    http.expectOne('/api/v1/hris/expense-approval-tiers').flush({ message: 'Success', data: [{ id: 't1', step: 1 }] });
    expect(result).toEqual([{ id: 't1', step: 1 }]);
  });

  it('filters tax documents by employee only when an id is given', () => {
    api.listTaxDocuments().subscribe();
    const all = http.expectOne('/api/v1/hris/tax-documents');
    expect(all.request.params.has('employeeId')).toBe(false);
    all.flush({ message: 'Success', data: [] });

    api.listTaxDocuments('e1').subscribe();
    const one = http.expectOne((pending) => pending.url === '/api/v1/hris/tax-documents');
    expect(one.request.params.get('employeeId')).toBe('e1');
    one.flush({ message: 'Success', data: [] });
  });

  it('sends the leave block range and uses PUT for carry-over rules', () => {
    api.listTeamLeaveBlocks('2026-01-01', '2026-06-30').subscribe();
    const blocks = http.expectOne((pending) => pending.url === '/api/v1/hris-governance/team-leave-blocks');
    expect(blocks.request.params.get('from')).toBe('2026-01-01');
    expect(blocks.request.params.get('to')).toBe('2026-06-30');
    blocks.flush({ message: 'Success', data: [] });

    api.saveLeaveCarryoverRule({ leavePolicyId: 'p1', maxDays: 5, expiryMonths: 3 }).subscribe();
    const rule = http.expectOne('/api/v1/hris-governance/leave-carryover-rules');
    expect(rule.request.method).toBe('PUT');
    expect(rule.request.body).toEqual({ leavePolicyId: 'p1', maxDays: 5, expiryMonths: 3 });
    rule.flush({ message: 'Success', data: {} });
  });

  it('encodes ids for compensation history and candidate references', () => {
    api.getCompensationHistory('a/b').subscribe();
    http.expectOne('/api/v1/hris/employees/a%2Fb/compensation-history').flush({ message: 'Success', data: [] });
    api.listCandidateReferences('c/1').subscribe();
    http.expectOne('/api/v1/hris-governance/candidates/c%2F1/references').flush({ message: 'Success', data: [] });
  });
});
