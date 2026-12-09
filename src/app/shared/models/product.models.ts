export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode?: string | null;
  category: string;
  categoryId?: string | null;
  parentProductId?: string | null;
  variantAttributes?: Record<string, string>;
  vendorId?: string | null;
  vendorName?: string | null;
  brand?: string | null;
  description?: string | null;
  warrantyDays?: number;
  salePrice: number;
  costPrice?: number;
  stock: number;
  trackingMode?: 'none' | 'batch_expiry' | 'serial_number';
  minStock?: number;
  unit: string;
  active: boolean;
  imageUrl?: string | null;
}

export interface ProductBarcodeAlias {
  id: string;
  productId: string;
  barcode: string;
  label: string | null;
  active: boolean;
}

export interface ProductRequest {
  name: string;
  sku: string;
  category: string;
  barcode?: string | null;
  categoryId?: string | null;
  parentProductId?: string | null;
  variantAttributes?: Record<string, string>;
  vendorId?: string | null;
  brand?: string | null;
  description?: string | null;
  warrantyDays?: number;
  salePrice: number;
  costPrice: number;
  stock: number;
  minStock?: number;
  unit: string;
  active: boolean;
}
