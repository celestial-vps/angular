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
