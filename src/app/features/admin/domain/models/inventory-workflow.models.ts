import { InventoryPage } from './inventory.models';
import { Sale } from '../../../../shared/models/sales.models';

export interface PurchaseOrderLine {
  id: string;
  itemType: 'product' | 'raw-material';
  productId: string | null;
  rawMaterialId: string | null;
  orderedQuantity: string;
  receivedQuantity: string;
  unitCost: string;
  product?: { id: string; sku: string; name: string; unit: string; trackingMode?: string } | null;
  rawMaterial?: { id: string; sku: string; name: string; unit: string; trackingMode?: string } | null;
}

export interface PurchaseOrder {
  id: string;
  vendorId: string;
  warehouseId: string;
  status: string;
  orderDate: string;
  expectedDate: string | null;
  receipts?: Array<{ id: string; receivedDate: string; evidenceUrls: string[] }>;
  vendor?: { id: string; name: string };
  warehouse?: { id: string; code: string; name: string };
  supplierResponse?: {
    status: 'accepted' | 'rejected';
    expectedArrivalDate: string | null;
    asnNumber: string | null;
    asnItems: Array<{ purchaseOrderLineId: string; quantity: string }>;
    note: string | null;
    respondedAt: string;
  } | null;
  items: PurchaseOrderLine[];
}

export interface PurchasePriceVarianceReport {
  from: string;
  to: string;
  summary: {
    lineCount: number;
    receivedQuantity: number;
    purchaseOrderTotal: number;
    invoiceTotal: number;
    varianceTotal: number;
  };
  data: Array<{
    receiptId: string;
    purchaseOrderId: string;
    receivedDate: string;
    invoiceNumber: string | null;
    vendorId: string;
    vendorName: string;
    receiptLineId: string;
    purchaseOrderLineId: string;
    sku: string;
    itemName: string;
    quantity: number;
    purchaseOrderUnitCost: number;
    invoiceUnitCost: number;
    varianceAmount: number;
    variancePercent: number | null;
  }>;
  pagination: { page: number; limit: number; total: number };
}

export interface SupplierReturn {
  id: string;
  vendorId: string;
  status: string;
  reason: string;
  resolutionNote: string | null;
  vendor?: { id: string; name: string };
  items: Array<{
    id: string;
    itemType: 'product' | 'raw-material';
    quantity: string;
    product?: { id: string; name: string; sku: string } | null;
    rawMaterial?: { id: string; name: string; sku: string } | null;
  }>;
}

export interface CycleCountSchedule {
  id: string;
  locationId: string;
  name: string;
  frequencyDays: number;
  nextDueDate: string;
  active: boolean;
  location?: { id: string; code: string; name: string; warehouseId: string };
  tasks?: CycleCountTask[];
}

export interface CycleCountTask {
  id: string;
  scheduleId: string;
  locationId: string;
  dueDate: string;
  status: 'due' | 'in_progress' | 'completed' | 'cancelled';
  schedule?: { id: string; name: string; frequencyDays: number };
  location?: { id: string; code: string; name: string; warehouseId: string };
  stocktake?: { id: string; status: string; countDate: string } | null;
}

export interface RecallTarget {
  targetType: 'lot' | 'serial';
  targetId: string;
  itemType: 'product' | 'raw-material';
  itemId: string;
  itemName: string;
  sku: string;
  identifier: string;
  expiryDate: string | null;
  quantity: string;
  isOnHold: boolean;
  isDirectlyHeld: boolean;
  locationName: string;
  warehouseName: string;
  receivedAt: string;
}

export interface FulfillmentOrder {
  id: string;
  saleId: string;
  fulfillmentType: 'pickup' | 'delivery';
  pickupLocation: string | null;
  pickupWindowStart: string | null;
  pickupWindowEnd: string | null;
  status: 'pending' | 'picking' | 'packed' | 'ready' | 'partially_shipped' | 'shipped' | 'delivered' | 'collected' | 'cancelled';
  pickingGuide?: Array<{
    stopNumber?: number;
    productId: string;
    productName: string;
    sku: string;
    locationCode: string;
    locationName: string;
    quantity: string;
  }>;
  recipientName: string | null;
  deliveryAddress: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  shipments?: Array<{
    id: string;
    carrier: string;
    trackingNumber: string;
    status: 'shipped' | 'delivered' | 'cancelled';
    /** Courier provider link, set once the shipment is booked with a courier (e.g. 'biteship'). */
    carrierProvider?: string | null;
    providerShipmentId?: string | null;
    providerTrackingId?: string | null;
    shippedAt: string;
    deliveredAt: string | null;
    items: Array<{
      id: string;
      saleItemId: string;
      quantity: string;
      saleItem?: { id: string; name: string; quantity: string | number };
    }>;
  }>;
  sale?: Sale & { customer?: { id: string; name: string; phone?: string | null } | null; customerPhone?: string | null };
}

export interface QualityInspection {
  id: string;
  status: 'pending' | 'completed';
  purchaseOrderReceiptId: string;
  receipt?: {
    id: string;
    invoiceNumber: string | null;
    landedCostAmount: string;
    purchaseOrder?: { id: string; vendor?: { name: string } };
  };
  items: Array<{
    id: string;
    itemType: 'product' | 'raw-material';
    quantity: string;
    status: 'pending' | 'accepted' | 'rejected';
    decisionNote: string | null;
    product?: { name: string; sku: string } | null;
    rawMaterial?: { name: string; sku: string } | null;
  }>;
}

export interface InventoryTransferOrder {
  id: string;
  status: 'pending_approval' | 'approved' | 'rejected' | 'dispatched' | 'received' | 'cancelled';
  scheduledDispatchAt?: string | null;
  requestedBy: string;
  decisionNote: string | null;
  notes: string | null;
  sourceLocation?: { code: string; name: string };
  destinationLocation?: { code: string; name: string };
  items: Array<{
    id: string;
    itemType: 'product' | 'raw-material';
    quantity: string;
    product?: { sku: string; name: string } | null;
    rawMaterial?: { sku: string; name: string } | null;
  }>;
}

export type WorkflowPage<T> = InventoryPage<T>;
