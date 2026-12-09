export interface SupplierPurchaseOrderLine {
  id: string;
  itemType: 'product' | 'raw-material';
  orderedQuantity: string;
  receivedQuantity: string;
  unitCost: string;
  product?: { id: string; sku: string; name: string; unit: string } | null;
  rawMaterial?: { id: string; sku: string; name: string; unit: string } | null;
}

export interface SupplierPurchaseOrder {
  id: string;
  status: string;
  orderDate: string;
  expectedDate: string | null;
  notes: string | null;
  items: SupplierPurchaseOrderLine[];
  supplierResponse?: {
    status: 'accepted' | 'rejected';
    expectedArrivalDate: string | null;
    asnNumber: string | null;
    asnItems: Array<{ purchaseOrderLineId: string; quantity: string }>;
    note: string | null;
    respondedAt: string;
  } | null;
}

export interface SupplierPurchaseOrderPage {
  data: SupplierPurchaseOrder[];
  pagination: { page: number; limit: number; total: number };
}

export interface SupplierPurchaseOrderResponse {
  status: 'accepted' | 'rejected';
  expectedArrivalDate?: string;
  asnNumber?: string;
  asnItems?: Array<{ purchaseOrderLineId: string; quantity: string }>;
  note?: string;
}

export interface SupplierPortalResponseRecord {
  id: string;
  purchaseOrderId: string;
  vendorId: string;
  status: 'accepted' | 'rejected';
  expectedArrivalDate: string | null;
  asnNumber: string | null;
  asnItems: Array<{ purchaseOrderLineId: string; quantity: string }>;
  note: string | null;
  respondedAt: string;
}
