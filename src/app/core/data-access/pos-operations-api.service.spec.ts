import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ApiErrorLogEntry,
  DatabaseBackupFile,
  DatabaseBackupStatus,
  DatabaseRestoreTestResult,
  PosBusinessPolicy,
  PosTransactionAnomaly,
  SaleVoidRequest,
  ServiceReadiness,
} from '../../shared/models/pos-operations.models';
import { PosOperationsApiService } from './pos-operations-api.service';

describe('PosOperationsApiService', () => {
  let api: PosOperationsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(PosOperationsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('rejects malformed active-promotion data instead of returning undefined', () => {
    let responseError: unknown;
    api.getActivePromotions().subscribe({ error: (error: unknown) => (responseError = error) });
    http.expectOne('/api/v1/pos/promotions/active').flush({ message: 'Success', data: null });

    expect(responseError).toBeInstanceOf(Error);
    if (!(responseError instanceof Error)) throw new Error('Expected an invalid response error.');
    expect(responseError.message).toContain('expected an array');
  });

  it('accepts a raw promotion array response', () => {
    let response: unknown;
    api.getActivePromotions().subscribe((promotions) => (response = promotions));
    http.expectOne('/api/v1/pos/promotions/active').flush([]);

    expect(response).toEqual([]);
  });

  it('unwraps promotions from the standard API envelope', () => {
    let response: unknown;
    api.getActivePromotions().subscribe((promotions) => (response = promotions));
    http.expectOne('/api/v1/pos/promotions/active').flush({ message: 'Success', data: [] });

    expect(response).toEqual([]);
  });

  it('accepts a business policy already unwrapped by the auth interceptor', () => {
    const policy: PosBusinessPolicy = {
      id: 1,
      currencyPerPoint: '1.00',
      spendPerEarnedPoint: '10000.00',
      silverTierPoints: 1000,
      goldTierPoints: 5000,
      platinumTierPoints: 20000,
      minimumMarginPercent: '0.00',
      updatedBy: null,
      updatedAt: '2026-12-06T05:41:01.459Z',
    };
    let response: PosBusinessPolicy | undefined;

    api.getBusinessPolicy().subscribe((result) => (response = result));
    http.expectOne('/api/v1/pos/business-policy').flush(policy);

    expect(response).toEqual(policy);
  });

  it('sends price simulation requests and unwraps the result', () => {
    const simulation = {
      productId: '00000000-0000-4000-8000-000000000001',
      currentPrice: '100.00',
      proposedPrice: '90.00',
      costPrice: '80.00',
      grossProfit: '10.00',
      currentMarginPercent: 20,
      proposedMarginPercent: 11.11,
      minimumMarginPercent: 15,
      belowMinimumMargin: true,
    };
    let response: unknown;

    api.simulatePriceChange({ productId: simulation.productId, unitPrice: '90.00' })
      .subscribe((result) => (response = result));
    const request = http.expectOne('/api/v1/pos/price-rules/simulate');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ productId: simulation.productId, unitPrice: '90.00' });
    request.flush({ message: 'Success', data: simulation });

    expect(response).toEqual(simulation);
  });

  it('redeems a loyalty reward with the supplied idempotency key', () => {
    const redemption = {
      id: '00000000-0000-4000-8000-000000000003',
      rewardId: '00000000-0000-4000-8000-000000000001',
      customerId: '00000000-0000-4000-8000-000000000002',
      loyaltyTransactionId: '00000000-0000-4000-8000-000000000004',
      status: 'pending' as const,
      fulfilledAt: null,
      createdAt: '2026-12-09T00:00:00.000Z',
    };
    let response: unknown;

    api.redeemLoyaltyReward(redemption.rewardId, 'request-key-0001')
      .subscribe((result) => (response = result));
    const request = http.expectOne(`/api/v1/loyalty/rewards/${redemption.rewardId}/redeem`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ idempotencyKey: 'request-key-0001' });
    request.flush({ message: 'Success', data: redemption });

    expect(response).toEqual(redemption);
  });

  it('accepts a readiness response already unwrapped by the auth interceptor', () => {
    const readiness: ServiceReadiness = {
      status: 'ok',
      services: { database: true, redis: true, kafka: true },
    };
    let response: ServiceReadiness | undefined;

    api.getReadiness().subscribe((result) => (response = result));
    http.expectOne('/health/ready').flush(readiness);

    expect(response).toEqual(readiness);
  });

  it('unwraps the recent error log response from the monitoring endpoint', () => {
    const entries: ApiErrorLogEntry[] = [{
      timestamp: '2026-12-07T06:00:00.000Z',
      status: 500,
      method: 'GET',
      path: '/api/v1/inventory/balances',
      name: 'InternalServerError',
    }];
    let response: ApiErrorLogEntry[] | undefined;

    api.getRecentErrors().subscribe((result) => (response = result));
    http.expectOne('/api/v1/monitoring/errors').flush({ message: 'Success', data: entries });

    expect(response).toEqual(entries);
  });

  it('loads backup status and calls the guarded backup and restore-test endpoints', () => {
    const status: DatabaseBackupStatus = {
      directory: 'D:\\RetailBackups',
      retentionDays: 30,
      backupCron: '0 2 * * *',
      restoreTestCron: '0 3 * * 0',
      timezone: 'Asia/Jakarta',
      backups: [],
    };
    const backup: DatabaseBackupFile = {
      fileName: 'retail-pos-backup-1765087200000-12345678-1234-1234-1234-123456789012.dump',
      sizeBytes: 512,
      createdAt: '2026-12-07T06:00:00.000Z',
    };
    const restoreResult: DatabaseRestoreTestResult = {
      backupFileName: backup.fileName,
      restoredTableCount: 12,
      testedAt: '2026-12-07T06:00:00.000Z',
    };

    api.getDatabaseBackupStatus().subscribe((result) => expect(result).toEqual(status));
    http.expectOne('/api/v1/monitoring/backups').flush({ message: 'Success', data: status });

    api.createDatabaseBackup().subscribe((result) => expect(result).toEqual(backup));
    http.expectOne({ method: 'POST', url: '/api/v1/monitoring/backups' })
      .flush({ message: 'Success', data: backup });

    api.testDatabaseBackupRestore().subscribe((result) => expect(result).toEqual(restoreResult));
    http.expectOne({ method: 'POST', url: '/api/v1/monitoring/backups/restore-test' })
      .flush({ message: 'Success', data: restoreResult });
  });

  it('creates payment disputes and updates their audited status', () => {
    const dispute = {
      id: '00000000-0000-4000-8000-000000000003',
      saleId: null,
      paymentReference: 'pay-123',
      providerReference: null,
      paymentMethod: 'qris' as const,
      amount: '500.00',
      reason: 'Duplicate payment',
      evidenceSummary: 'Receipt reference R-123',
      responseDueAt: '2026-12-20T00:00:00.000Z',
      status: 'open' as const,
      resolutionNote: null,
      resolvedAt: null,
      createdAt: '2026-12-10T00:00:00.000Z',
      history: [],
    };
    let response: unknown;

    api.createPaymentDispute({
      paymentReference: dispute.paymentReference,
      paymentMethod: dispute.paymentMethod,
      amount: '500.00',
      reason: dispute.reason,
      evidenceSummary: dispute.evidenceSummary,
      responseDueAt: dispute.responseDueAt,
    }).subscribe((result) => (response = result));
    http.expectOne({ method: 'POST', url: '/api/v1/pos/payment-disputes' })
      .flush({ message: 'Success', data: dispute });
    expect(response).toEqual(dispute);

    api.changePaymentDisputeStatus(dispute.id, {
      status: 'won',
      resolutionNote: 'Provider accepted the evidence.',
    }).subscribe((result) => (response = result));
    http.expectOne({ method: 'PATCH', url: `/api/v1/pos/payment-disputes/${dispute.id}/status` })
      .flush({ message: 'Success', data: { ...dispute, status: 'won' } });
    expect(response).toEqual({ ...dispute, status: 'won' });
  });

  it('submits sale void requests and loads approval and explainable anomaly queues', () => {
    const voidRequest: SaleVoidRequest = {
      id: '00000000-0000-4000-8000-000000000003',
      saleId: '00000000-0000-4000-8000-000000000004',
      reason: 'Duplicate checkout',
      status: 'pending',
      requestedBy: 'cashier-1',
      requesterName: 'Cashier',
      decisionBy: null,
      deciderName: null,
      decisionNote: null,
      decisionAt: null,
      saleReturnId: null,
      sale: { id: '00000000-0000-4000-8000-000000000004', status: 'done', total: '50.00' },
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };
    const anomaly: PosTransactionAnomaly = {
      eventType: 'discount',
      eventId: voidRequest.saleId,
      saleId: voidRequest.saleId,
      amount: '15.00',
      reason: null,
      occurredAt: voidRequest.createdAt,
      explanation: '15% discount exceeded the 10% review threshold.',
      reviewStatus: 'open',
      reviewNote: null,
      reviewedBy: null,
      reviewedAt: null,
    };
    let response: unknown;

    api.requestSaleVoid(voidRequest.saleId, voidRequest.reason).subscribe((result) => (response = result));
    http.expectOne({ method: 'POST', url: `/api/v1/sales/${voidRequest.saleId}/void-requests` })
      .flush({ message: 'Success', data: voidRequest });
    expect(response).toEqual(voidRequest);

    api.getSaleVoidRequests().subscribe((result) => (response = result));
    http.expectOne((request) =>
      request.url === '/api/v1/sales/void-requests' && request.params.get('status') === 'pending'
    ).flush({ message: 'Success', data: { data: [voidRequest], pagination: { page: 1, limit: 100, total: 1 } } });
    expect((response as { data: SaleVoidRequest[] }).data).toEqual([voidRequest]);

    api.getTransactionAnomalies().subscribe((result) => (response = result));
    http.expectOne((request) =>
      request.url === '/api/v1/sales/anomaly-review' && request.params.get('status') === 'open'
    ).flush({ message: 'Success', data: { data: [anomaly], pagination: { page: 1, limit: 100, total: 1 } } });
    expect((response as { data: PosTransactionAnomaly[] }).data).toEqual([anomaly]);

    api.decideSaleVoidRequest(voidRequest.id, {
      status: 'rejected',
      decisionNote: 'Receipt confirms separate transaction.',
    }).subscribe((result) => (response = result));
    http.expectOne({ method: 'PATCH', url: `/api/v1/sales/void-requests/${voidRequest.id}/decision` })
      .flush({ message: 'Success', data: { ...voidRequest, status: 'rejected' } });
    expect((response as SaleVoidRequest).status).toBe('rejected');

    api.reviewTransactionAnomaly({
      eventType: 'discount',
      eventId: anomaly.eventId,
      status: 'reviewed',
      note: 'Promosi sesuai kebijakan.',
    }).subscribe((result) => (response = result));
    http.expectOne({ method: 'PATCH', url: '/api/v1/sales/anomaly-review' })
      .flush({
        message: 'Success',
        data: {
          eventType: 'discount',
          eventId: anomaly.eventId,
          status: 'reviewed',
          note: 'Promosi sesuai kebijakan.',
          reviewedBy: 'admin-1',
          reviewedAt: voidRequest.createdAt,
        },
      });
    expect(response).toEqual({
      eventType: 'discount',
      eventId: anomaly.eventId,
      reviewStatus: 'reviewed',
      reviewNote: 'Promosi sesuai kebijakan.',
      reviewedBy: 'admin-1',
      reviewedAt: voidRequest.createdAt,
    });
  });

  it('downloads the admin audit export for a selected date range', () => {
    const csv = new Blob(['timestamp,action\r\n']);
    let response: Blob | undefined;
    api.exportAuditLogs('2026-12-01', '2026-12-08').subscribe((value) => (response = value));
    const request = http.expectOne((pending) =>
      pending.url === '/api/v1/audit-logs/export.csv' &&
      pending.params.get('from') === '2026-12-01' &&
      pending.params.get('to') === '2026-12-08'
    );
    request.flush(csv);
    expect(response).toEqual(csv);
  });
});
