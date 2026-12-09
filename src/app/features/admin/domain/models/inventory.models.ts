export interface InventoryLocation {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  locationType?: 'storage' | 'bin' | 'receiving' | 'shipping' | 'quarantine' | 'transit';
  active: boolean;
}

export interface InventoryWarehouse {
  id: string;
  code: string;
  name: string;
  branchId?: string;
  branch?: { id: string; code: string; name: string; active?: boolean };
  active: boolean;
  isPosDefault: boolean;
  locations: InventoryLocation[];
}

export interface PosInventoryReservation {
  id: string;
  itemType: 'product';
  productId: string;
  locationId: string;
  quantity: string;
  status: 'reserved' | 'backordered' | 'released' | 'checkout' | 'fulfilled';
  serialNumbers: string[];
  product?: { id: string; sku: string; name: string; unit: string };
  location?: { id: string; code: string; name: string; warehouseId: string };
}

export interface InventoryScanResult {
  itemType: 'product' | 'raw-material';
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  unit: string;
  trackingMode: 'none' | 'batch_expiry' | 'serial_number';
  salePrice?: string;
  availableByWarehouse: Array<{
    warehouseId: string;
    warehouseCode: string;
    warehouseName: string;
    available: number;
  }>;
}

export interface InventoryBalance {
  id: string;
  itemType: 'product' | 'raw-material';
  itemId: string;
  sku: string;
  name: string;
  unit: string;
  trackingMode: 'none' | 'batch_expiry' | 'serial_number';
  location: Pick<InventoryLocation, 'id' | 'code' | 'name' | 'warehouseId'>;
  onHand: string;
  reserved: string;
  available: string;
  averageCost: string;
  totalValue: string;
}

export interface InventoryItemOption {
  id: string;
  sku: string;
  name: string;
  unit: string;
  stock: number;
  costPrice?: number;
  unitCost?: number;
  trackingMode?: 'none' | 'batch_expiry' | 'serial_number';
}

export interface InventoryMovement {
  id: string;
  itemType: 'product' | 'raw-material';
  productId: string | null;
  rawMaterialId: string | null;
  locationId: string;
  quantityDelta: string;
  unitCost: string;
  valueDelta: string;
  event: { eventType: string; reference: string | null; occurredAt: string; notes: string | null };
  product?: { name: string; sku: string } | null;
  rawMaterial?: { name: string; sku: string } | null;
  location: { name: string; code: string };
  createdAt: string;
}

export interface InventoryLot {
  id: string;
  itemType: 'product' | 'raw-material';
  productId: string | null;
  rawMaterialId: string | null;
  lotNumber: string;
  expiryDate: string;
  onHand: string;
  unitCost: string;
  product?: { name: string; sku: string } | null;
  rawMaterial?: { name: string; sku: string } | null;
  location: { name: string; code: string };
}

export interface InventoryStocktake {
  id: string;
  locationId: string;
  status: 'draft' | 'posted';
  countDate: string;
  notes: string | null;
  location: { name: string; code: string };
  lines: Array<{
    id: string;
    itemType: 'product' | 'raw-material';
    productId: string | null;
    rawMaterialId: string | null;
    expectedQuantity: string;
    countedQuantity: string;
  }>;
}

export interface InventoryStocktakeSubmission {
  idempotencyKey?: string;
  locationId: string;
  cycleCountTaskId?: string;
  countDate: string;
  notes?: string;
  lines: Array<{
    itemType: 'product' | 'raw-material';
    itemId: string;
    countedQuantity: number;
    serialNumbers?: string[];
    lotNumber?: string;
    expiryDate?: string;
  }>;
}

export interface InventoryPage<T> {
  data: T[];
  pagination: { page: number; limit: number; total: number };
}

export interface InventoryReorderAlert {
  itemType: 'product' | 'raw-material';
  itemId: string;
  sku: string;
  name: string;
  unit: string;
  available: number;
  reorderPoint: number;
  suggestedQuantity: number;
}

export interface InventoryReorderSetting {
  warehouseId: string;
  itemType: 'product' | 'raw-material';
  itemId: string;
  reorderPoint: number;
  reorderQuantity: number;
  customized: boolean;
}

export interface InventoryHistoryReport {
  from: string;
  to: string;
  deadStockDays: number;
  summary: {
    totalItems: number;
    totalValue: number;
    totalCostOfGoodsSold: number;
    averageInventoryValue: number;
    turnoverRatio: number;
    deadStockValue: number;
    deadStockItems: number;
  };
  data: InventoryHistoryRow[];
  pagination: { page: number; limit: number; total: number };
}

export interface InventoryHistoryRow {
  itemType: 'product' | 'raw-material';
  itemId: string;
  itemName: string;
  sku: string;
  unit: string;
  warehouseId: string;
  warehouseName: string;
  locationId: string;
  locationName: string;
  openingQuantity: number;
  openingValue: number;
  closingQuantity: number;
  closingValue: number;
  costOfGoodsSold: number;
  averageInventoryValue: number;
  turnoverRatio: number;
  daysSinceLastMovement: number;
  lastMovementAt: string;
  age0To30Quantity: number;
  age31To90Quantity: number;
  ageOver90Quantity: number;
  untrackedAgeQuantity: number;
  isDeadStock: boolean;
}

export interface InventoryItemLine {
  itemType: 'product' | 'raw-material';
  itemId: string;
  quantity: string;
  unitCost?: string;
  lotNumber?: string;
  expiryDate?: string;
  serialNumbers?: string[];
}
