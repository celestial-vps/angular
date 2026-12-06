export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode?: string | null;
  category: string;
  categoryId?: string | null;
  vendorId?: string | null;
  vendorName?: string | null;
  brand?: string | null;
  description?: string | null;
  salePrice: number;
  costPrice?: number;
  stock: number;
  trackingMode?: 'none' | 'batch_expiry' | 'serial_number';
  minStock?: number;
  unit: string;
  active: boolean;
  imageUrl?: string | null;
}

export interface ProductRequest {
  name: string;
  sku: string;
  category: string;
  barcode?: string | null;
  categoryId?: string | null;
  vendorId?: string | null;
  brand?: string | null;
  description?: string | null;
  salePrice: number;
  costPrice: number;
  stock: number;
  minStock?: number;
  unit: string;
  active: boolean;
}
