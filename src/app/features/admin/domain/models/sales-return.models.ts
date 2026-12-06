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
  paymentMethod: 'cash' | 'bank_transfer' | 'card';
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
  refundPaymentMethod: 'cash' | 'bank_transfer' | 'card';
  refundAmount: string;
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
  refundPaymentMethod?: 'cash' | 'bank_transfer' | 'card';
  items: Array<{
    saleItemId: string;
    quantity: number;
    restock: boolean;
    serialNumbers?: string[];
  }>;
}
