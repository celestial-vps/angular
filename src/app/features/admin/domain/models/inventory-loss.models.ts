export interface InventoryLossRequest {
  inventoryType: 'product' | 'raw-material';
  productId?: string;
  rawMaterialId?: string;
  quantity: number;
  reason: 'expired' | 'damaged';
  occurredAt: string;
  notes?: string;
}

export interface InventoryLoss {
  id: string;
  inventoryType: 'product' | 'raw-material';
  productId: string | null;
  rawMaterialId: string | null;
  itemName: string;
  quantity: number;
  reason: 'expired' | 'damaged';
  occurredAt: string;
  unitCost: number;
  totalCost: number;
  notes: string | null;
}
