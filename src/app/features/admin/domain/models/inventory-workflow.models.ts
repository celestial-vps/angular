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
  vendor?: { id: string; name: string };
  warehouse?: { id: string; code: string; name: string };
  items: PurchaseOrderLine[];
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
  status: 'pending' | 'picking' | 'packed' | 'ready' | 'shipped' | 'delivered' | 'collected' | 'cancelled';
  recipientName: string | null;
  deliveryAddress: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  sale?: Sale & { customer?: { id: string; name: string } | null };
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
