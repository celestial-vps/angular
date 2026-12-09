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

  it('unwraps scheduled report pages and forwards pagination', () => {
    let result: unknown;
    api.listScheduledCustomReports(2, 10).subscribe((page) => (result = page));
    const request = http.expectOne(
      (pending) =>
        pending.url === '/api/v1/reports/schedules' &&
        pending.params.get('page') === '2' &&
        pending.params.get('limit') === '10',
    );
    request.flush({
      message: 'Success',
      data: { data: [], pagination: { page: 2, limit: 10, total: 0 } },
    });

    expect(result).toEqual({ data: [], pagination: { page: 2, limit: 10, total: 0 } });
  });

  it('creates scheduled reports using the API envelope', () => {
    const input = {
      name: 'Weekly sales',
      recipientEmail: 'owner@example.test',
      reportTypes: ['sales' as const],
      frequency: 'weekly' as const,
      weekday: 1,
      sendHour: 8,
      sendMinute: 30,
      timezone: 'Asia/Jakarta',
    };
    let result: unknown;
    api.createScheduledCustomReport(input).subscribe((report) => (result = report));
    const request = http.expectOne('/api/v1/reports/schedules');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(input);
    request.flush({
      message: 'Success',
      data: { id: 'report-1', ...input, createdBy: 'user-1', active: true },
    });

    expect(result).toEqual({ id: 'report-1', ...input, createdBy: 'user-1', active: true });
  });
});
