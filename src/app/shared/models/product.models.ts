export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode?: string | null;
  category: string;
  categoryId?: string | null;
  parentProductId?: string | null;
  parentProductName?: string | null;
  parentProductSku?: string | null;
  variantAttributes?: Record<string, string>;
  vendorId?: string | null;
  vendorName?: string | null;
  brand?: string | null;
  description?: string | null;
  warrantyDays?: number;
  shippingWeightKg?: number | string;
  salePrice: number;
  costPrice?: number;
  stock: number;
  trackingMode?: 'none' | 'batch_expiry' | 'serial_number';
  minStock?: number;
  unit: string;
  unitConversions?: ProductUnitConversion[];
  active: boolean;
  imageUrl?: string | null;
}

export interface ProductUnitConversion {
  id: string;
  unitName: string;
  baseQuantity: number;
}

export interface ProductBarcodeAlias {
  id: string;
  productId: string;
  barcode: string;
  label: string | null;
  active: boolean;
}

export interface ProductDataQualityRecord {
  id: string;
  name: string;
  sku: string;
  category: string;
  description: string | null;
  imageUrl: string | null;
  unit: string;
  missingFields: Array<'image' | 'category' | 'description' | 'unit'>;
}

export interface ProductDataQualityReport {
  data: ProductDataQualityRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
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
  shippingWeightKg?: number;
  salePrice: number;
  costPrice: number;
  stock: number;
  minStock?: number;
  unit: string;
  active: boolean;
}
