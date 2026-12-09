export interface RawMaterial {
  id: string;
  sku: string;
  barcode?: string | null;
  name: string;
  category: string;
  unit: string;
  stock: number;
  reorderLevel: number;
  unitCost: number;
  trackingMode?: 'none' | 'batch_expiry' | 'serial_number';
  storageLocation?: string | null;
  preferredVendorId?: string | null;
  preferredVendorName?: string | null;
  active: boolean;
}

export interface SupplierCostChangeRequest {
  id: string;
  rawMaterialId: string;
  vendorId: string;
  currentUnitCost: number;
  proposedUnitCost: number;
  changePercent: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  rawMaterial?: Pick<RawMaterial, 'id' | 'sku' | 'name' | 'unitCost'>;
  vendor?: { id: string; name: string };
  requester?: { id: string; name: string };
}
