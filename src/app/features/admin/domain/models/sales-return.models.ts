export interface ReturnableSaleItem {
  id: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: string;
  returnedQuantity: number;
  returnableQuantity: number;
  requiresSerials: boolean;
  returnableSerialNumbers: string[];
}

export interface ReturnableSale {
  id: string;
  createdAt: string;
  total: string;
  paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'gift_card' | 'store_credit';
  giftCardAmount: string;
  storeCreditAmount?: string;
  customerId?: string | null;
  items: ReturnableSaleItem[];
}

export interface SalesReturnLine {
  id: string;
  saleItemId: string;
  productName: string;
  sku: string;
  quantity: number;
  restocked: boolean;
  revenueAmount: string;
  taxAmount: string;
  costAmount: string;
  serialNumber: string | null;
}

export interface SalesReturn {
  id: string;
  saleId: string;
  reason: string;
  refundPaymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'gift_card' | 'store_credit';
  refundAmount: string;
  giftCardRefundAmount: string;
  storeCreditRefundAmount?: string;
  revenueAmount: string;
  taxAmount: string;
  restockedCost: string;
  createdAt: string;
  lines: SalesReturnLine[];
}

export interface SalesReturnPage {
  data: SalesReturn[];
  pagination: { page: number; limit: number; total: number };
}

export interface SalesReturnRequest {
  reason: string;
  refundPaymentMethod?: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'store_credit';
  items: Array<{
    saleItemId: string;
    quantity: number;
    restock: boolean;
    serialNumbers?: string[];
  }>;
}

export interface SalesExchangeRequest {
  return: {
    reason: string;
    items: SalesReturnRequest['items'];
  };
  replacement: {
    items: Array<{ productId: string; quantity: number }>;
    amountPaid: string;
    paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc';
  };
}

export interface SalesExchange {
  id: string;
  sourceSaleId: string;
  returnId: string;
  replacementSaleId: string;
  replacementStatus: string | null;
  replacementTotal: string | null;
  refundAmount: string;
  storeCreditUsed: string;
  createdAt: string;
}

export interface CustomerReturnRequestRecord {
  id: string;
  saleId: string;
  customerId: string;
  requestData: SalesReturnRequest;
  status: 'pending' | 'approved' | 'rejected';
  decisionNote?: string | null;
  decisionAt?: string | null;
  saleReturnId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerReturnRequestPage {
  data: CustomerReturnRequestRecord[];
  pagination: { page: number; limit: number; total: number };
}
