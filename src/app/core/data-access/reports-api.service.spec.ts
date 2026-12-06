import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../http/auth.interceptor';
import { ReportsApiService } from './reports-api.service';

describe('ReportsApiService', () => {
  let api: ReportsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(ReportsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('normalizes financial report values and forwards the selected period', () => {
    let result: unknown;
    api.getProfitLossReport('2026-11-01', '2026-11-27').subscribe((report) => (result = report));
    const request = http.expectOne(
      (pending) =>
        pending.url === '/api/v1/reports/profit-loss' &&
        pending.params.get('from') === '2026-11-01' &&
        pending.params.get('to') === '2026-11-27',
    );
    request.flush({
      message: 'Success',
      data: {
        from: '2026-11-01',
        to: '2026-11-27',
        revenue: '100000.00',
        cogs: '60000.00',
        writeOffs: '5000.00',
        grossProfit: '40000.00',
        netProfit: '35000.00',
      },
    });

    expect(result).toEqual({
      from: '2026-11-01',
      to: '2026-11-27',
      revenue: 100000,
      cogs: 60000,
      writeOffs: 5000,
      grossProfit: 40000,
      netProfit: 35000,
    });
  });
});
