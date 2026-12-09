import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { SupplierPaymentBatch, SupplierReconciliation, SupplierStatementLineInput, SupplierStatementPreview } from '../../features/admin/domain/models/supplier-finance.models';

@Injectable({ providedIn: 'root' })
export class SupplierFinanceApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/supplier-finance';
  preview(input: { vendorId: string; statementReference: string; statementDate: string; lines: SupplierStatementLineInput[] }): Observable<SupplierStatementPreview> {
    return this.http.post<SupplierStatementPreview>(`${this.baseUrl}/reconciliations/preview`, input);
  }
  reconcile(input: { vendorId: string; statementReference: string; statementDate: string; lines: SupplierStatementLineInput[] }): Observable<SupplierStatementPreview & { id: string; status: string }> {
    return this.http.post<SupplierStatementPreview & { id: string; status: string }>(`${this.baseUrl}/reconciliations`, input);
  }
  listReconciliations(): Observable<SupplierReconciliation[]> {
    return this.http.get<SupplierReconciliation[]>(`${this.baseUrl}/reconciliations`, { params: new HttpParams().set('limit', '50') });
  }
  createPaymentBatch(input: { batchReference: string; paymentDate: string; cashAvailable: number | null; items: Array<{ openItemId: string; discountPercent: number; discountDeadline: string | null }> }): Observable<SupplierPaymentBatch> {
    return this.http.post<SupplierPaymentBatch>(`${this.baseUrl}/payment-batches`, input);
  }
  reviewPaymentBatch(id: string): Observable<SupplierPaymentBatch> {
    return this.http.post<SupplierPaymentBatch>(`${this.baseUrl}/payment-batches/${id}/review`, {});
  }
}
