export type BranchProductStatus = 'sellable' | 'hold' | 'clearance' | 'discontinued';
export type QualityHoldStatus = 'pending' | 'approved' | 'rejected' | 'cleared';
export type DisplayStockType = 'display' | 'demo';

export interface MerchandisingProduct {
  productId: string;
  sku: string;
  name: string;
  salePrice: number;
  status: BranchProductStatus;
  markdownPrice: number | null;
  note: string | null;
  displayQuantity: number | null;
  readiness: Record<string, boolean>;
}

export interface QualityHold {
  id: string;
  branchId: string;
  productId: string;
  sku: string;
  productName: string;
  warehouseId: string | null;
  itemCondition: 'damage' | 'sample' | 'display';
  quantity: number;
  reason: string;
  status: QualityHoldStatus;
  expiresAt: string | null;
  createdAt: string;
  decisionNote: string | null;
}

export interface DisplayStock {
  productId: string;
  sku: string;
  name: string;
  stockType: DisplayStockType;
  quantity: number;
  note: string | null;
  updatedAt: string;
}

export interface MarkdownPolicy {
  branchId: string;
  maxMarkdownPercent: number;
  minimumMarginPercent: number;
  approvalThresholdPercent: number;
  updatedAt: string | null;
}

export interface ProductSubstitute {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  substituteProductId: string;
  substituteSku: string;
  substituteName: string;
  reason: string;
  active: boolean;
}

export interface ShelfPlacement {
  productId: string;
  shelf: string;
  position: string;
  facings: number;
}

export interface ShelfLayout {
  id: string;
  branchId: string;
  name: string;
  zone: string;
  placements: ShelfPlacement[];
}

export interface ShelfInspection {
  id: string;
  layoutId: string;
  checklist: { label: string; passed: boolean; note?: string | null }[];
  notes: string | null;
  inspectedAt: string;
}

export interface ProductReadiness {
  branchId: string;
  productId: string;
  checklist: Record<string, boolean>;
}

export interface CatalogPreviewProduct {
  productId: string;
  sku: string;
  name: string;
  barcode: string | null;
  regularPrice: number;
  sellPrice: number;
  unit: string;
  status: BranchProductStatus;
  displayQuantity: number | null;
  hasSubstitutes: boolean;
}

export const readinessChecklistLabels: Record<string, string> = {
  images: 'Foto produk',
  barcode: 'Barcode',
  pricing: 'Harga disetujui',
  shelf: 'Penempatan rak',
  training: 'Briefing kasir',
  compliance: 'Label dan kepatuhan',
  inventory: 'Stok awal tersedia',
};
