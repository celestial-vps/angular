export interface SupplierStatementLineInput { invoiceReference: string; amount: number; }
export interface SupplierStatementPreview {
  vendorId: string; statementReference: string; statementDate: string;
  lines: Array<Omit<SupplierStatementLineInput, 'amount'> & { statementAmount: number | string; openItemId: string | null; systemAmount: number | null; result: 'matched' | 'amount_mismatch' | 'unmatched' | 'possible_duplicate' }>;
  matchedCount: number; discrepancyCount: number;
}
export interface SupplierReconciliation {
  id: string; vendorId: string; vendorName: string; statementReference: string; statementDate: string;
  lineCount: number; matchedCount: number; discrepancyCount: number; status: string; createdAt: string;
}
export interface SupplierPaymentBatch {
  id: string; batchReference: string; paymentDate: string; itemCount: number; grossTotal: string;
  discountTotal: string; netTotal: string; cashAvailable: string | null; cashShortfall: string | null; status: string;
}
