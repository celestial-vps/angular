import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { GovernanceAnalyticsApiService } from './governance-analytics-api.service';

describe('GovernanceAnalyticsApiService', () => {
  let api: GovernanceAnalyticsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    api = TestBed.inject(GovernanceAnalyticsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('unwraps the API envelope for access reviews', () => {
    let result: unknown;
    api.listAccessReviews().subscribe((rows) => (result = rows));
    http.expectOne('/api/v1/governance/access-reviews').flush({ message: 'Success', data: [{ id: 'c1', name: 'Q3' }] });
    expect(result).toEqual([{ id: 'c1', name: 'Q3' }]);
  });

  it('encodes ids and posts the decision payload', () => {
    api.decideAccessReviewItem('item/1', { decision: 'revoke', note: 'resign' }).subscribe();
    const request = http.expectOne('/api/v1/governance/access-reviews/items/item%2F1/decision');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ decision: 'revoke', note: 'resign' });
    request.flush({ message: 'Success', data: { id: 'item/1' } });
  });

  it('sends the KPI period and vendor item type as query params', () => {
    api.kpiSummary('2026-01-01', '2026-01-31').subscribe();
    const kpi = http.expectOne((pending) => pending.url === '/api/v1/governance/kpis/summary');
    expect(kpi.request.params.get('from')).toBe('2026-01-01');
    expect(kpi.request.params.get('to')).toBe('2026-01-31');
    kpi.flush({ message: 'Success', data: [] });

    api.vendorPriceComparison('raw-material').subscribe();
    const vendors = http.expectOne((pending) => pending.url === '/api/v1/governance/vendors/price-comparison');
    expect(vendors.request.params.get('itemType')).toBe('raw-material');
    vendors.flush({ message: 'Success', data: [] });
  });
});
