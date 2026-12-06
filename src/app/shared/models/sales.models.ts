export interface SaleItem {
  productId: string | null;
  name: string;
  sku: string;
  unitPrice: number | string;
  quantity: number;
  lineTotal: number | string;
}

export interface Sale {
  id: string;
  status: 'waiting' | 'done' | 'failed';
  paymentUrl?: string | null;
  subtotal: number | string;
  discountAmount: number | string;
  taxAmount: number | string;
  total: number | string;
  amountPaid: number | string;
  changeDue: number | string;
  paymentMethod?: 'cash' | 'bank_transfer' | 'card';
  paymentReference?: string | null;
  cashierShiftId?: string | null;
  channel?: 'in_store' | 'online' | 'phone' | 'marketplace';
  fulfillmentType?: 'counter' | 'pickup' | 'delivery';
  items: SaleItem[];
  createdAt: string;
}

export interface CheckoutRequest {
  items: Array<{ productId: string; quantity: number; serialNumbers?: string[]; reservationId?: string }>;
  warehouseId?: string;
  discount: { type: 'amount' | 'percent'; value: string };
  taxRate: string;
  amountPaid: string;
  paymentMethod?: 'cash' | 'bank_transfer' | 'card';
  customerId?: string;
  cashierShiftId?: string;
  couponCode?: string;
  loyaltyPoints?: number;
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
