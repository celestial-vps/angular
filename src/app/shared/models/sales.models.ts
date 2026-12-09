export interface SaleItem {
  id?: string;
  productId: string | null;
  name: string;
  sku: string;
  warrantyDays?: number;
  unitPrice: number | string;
  quantity: number;
  lineTotal: number | string;
  note?: string | null;
}

export interface SaleReturnSummary {
  id: string;
  saleId: string;
  reason: string;
  refundAmount: number | string;
  refundPaymentMethod?: string;
  storeCreditRefundAmount?: number | string;
  createdAt: string;
  lines: Array<{
    id: string;
    productName?: string;
    sku?: string;
    quantity: number;
  }>;
}

export interface Sale {
  id: string;
  status: 'waiting' | 'done' | 'failed' | 'voided';
  paymentUrl?: string | null;
  subtotal: number | string;
  discountAmount: number | string;
  taxAmount: number | string;
  total: number | string;
  amountPaid: number | string;
  changeDue: number | string;
  paymentMethod?: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'gift_card' | 'store_credit' | 'on_account';
  giftCardAmount?: number | string;
  storeCreditAmount?: number | string;
  paymentReference?: string | null;
  failureReason?: string | null;
  cashierShiftId?: string | null;
  channel?: 'in_store' | 'online' | 'phone' | 'marketplace';
  giftReceipt?: boolean;
  businessInvoice?: {
    companyName: string;
    taxId: string;
    billingAddress: string;
  } | null;
  fulfillmentType?: 'counter' | 'pickup' | 'delivery';
  fulfillmentDetails?: {
    recipientName?: string | null;
    deliveryAddress?: string | null;
    pickupLocation?: string | null;
    notes?: string | null;
  } | null;
  items: SaleItem[];
  createdAt: string;
  updatedAt?: string;
}

export interface CheckoutRequest {
  items: Array<{ productId: string; quantity: number; serialNumbers?: string[]; reservationId?: string; note?: string }>;
  warehouseId?: string;
  discount: { type: 'amount' | 'percent'; value: string };
  taxRate: string;
  amountPaid?: string;
  paymentMethod?: 'cash' | 'bank_transfer' | 'card' | 'qris' | 'edc' | 'gift_card' | 'store_credit' | 'on_account';
  giftCardCode?: string;
  storeCreditAmount?: string;
  customerId?: string;
  cashierShiftId?: string;
  couponCode?: string;
  loyaltyPoints?: number;
  giftReceipt?: boolean;
  businessInvoice?: {
    companyName: string;
    taxId: string;
    billingAddress: string;
  };
  channel?: 'in_store' | 'online' | 'phone' | 'marketplace';
  fulfillment?: {
    type: 'counter' | 'pickup' | 'delivery';
    recipientName?: string;
    address?: string;
    pickupLocation?: string;
    pickupWindowStart?: string;
    pickupWindowEnd?: string;
    notes?: string;
  };
}
