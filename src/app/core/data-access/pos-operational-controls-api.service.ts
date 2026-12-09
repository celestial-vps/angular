import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  PickupSlot,
  PosBankStatement,
  PosBankStatementRow,
  PosCashFund,
  PosCashFundTransaction,
  PosCashHandoff,
} from '../../shared/models/pos-operational-controls.models';

interface ApiResponse<T> {
  data: T;
}

@Injectable({ providedIn: 'root' })
export class PosOperationalControlsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/pos';

  listCashFunds(): Observable<PosCashFund[]> {
    return this.http.get<ApiResponse<PosCashFund[]>>(`${this.baseUrl}/cash-funds`).pipe(map((response) => response.data));
  }

  createCashFund(input: {
    branchId: string | null;
    code: string;
    name: string;
    fixedFloat: number;
    custodianId: string | null;
  }): Observable<PosCashFund> {
    return this.http.post<ApiResponse<PosCashFund>>(`${this.baseUrl}/cash-funds`, input).pipe(map((response) => response.data));
  }

  createCashFundTransaction(id: string, input: {
    transactionType: 'expense' | 'replenish';
    amount: number;
    reference: string;
    description: string;
    receiptReference: string | null;
  }): Observable<{ balance: string }> {
    return this.http.post<ApiResponse<{ balance: string }>>(`${this.baseUrl}/cash-funds/${id}/transactions`, input)
      .pipe(map((response) => response.data));
  }

  listCashFundTransactions(id: string): Observable<PosCashFundTransaction[]> {
    return this.http.get<ApiResponse<PosCashFundTransaction[]>>(`${this.baseUrl}/cash-funds/${id}/transactions`)
      .pipe(map((response) => response.data));
  }

  listCashHandoffs(): Observable<PosCashHandoff[]> {
    const params = new HttpParams().set('status', 'all').set('limit', 100);
    return this.http.get<ApiResponse<PosCashHandoff[]>>(`${this.baseUrl}/cash-handoffs`, { params })
      .pipe(map((response) => response.data));
  }

  createCashHandoff(input: {
    toUserId?: string;
    safeReference?: string;
    amount: number;
    note: string;
  }): Observable<PosCashHandoff> {
    return this.http.post<ApiResponse<PosCashHandoff>>(`${this.baseUrl}/cash-handoffs`, input)
      .pipe(map((response) => response.data));
  }

  decideCashHandoff(id: string, status: 'accepted' | 'rejected', decisionNote: string): Observable<PosCashHandoff> {
    return this.http.patch<ApiResponse<PosCashHandoff>>(`${this.baseUrl}/cash-handoffs/${id}/decision`, {
      status,
      decisionNote,
    }).pipe(map((response) => response.data));
  }

  importBankStatement(input: { accountLabel: string; statementReference: string; csv: string }): Observable<PosBankStatement> {
    return this.http.post<ApiResponse<PosBankStatement>>(`${this.baseUrl}/bank-statements/import`, input)
      .pipe(map((response) => response.data));
  }

  listBankStatements(): Observable<PosBankStatement[]> {
    const params = new HttpParams().set('limit', 100);
    return this.http.get<ApiResponse<PosBankStatement[]>>(`${this.baseUrl}/bank-statements`, { params })
      .pipe(map((response) => response.data));
  }

  listBankStatementRows(id: string): Observable<PosBankStatementRow[]> {
    return this.http.get<ApiResponse<PosBankStatementRow[]>>(`${this.baseUrl}/bank-statements/${id}/rows`)
      .pipe(map((response) => response.data));
  }

  listPickupSlots(warehouseId: string): Observable<PickupSlot[]> {
    const params = new HttpParams().set('warehouseId', warehouseId);
    return this.http.get<ApiResponse<PickupSlot[]>>(`${this.baseUrl}/fulfillment/pickup-slots`, { params })
      .pipe(map((response) => response.data));
  }

  createPickupSlot(input: { warehouseId: string; startsAt: string; endsAt: string; capacity: number }): Observable<PickupSlot> {
    return this.http.post<ApiResponse<PickupSlot>>(`${this.baseUrl}/fulfillment/pickup-slots`, input)
      .pipe(map((response) => response.data));
  }
}
