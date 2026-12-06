export interface PurchaseItemRequest {
  rawMaterialId: string;
  quantity: number;
  unitCost: number;
  lotNumber?: string;
  expiryDate?: string;
  serialNumbers?: string[];
}

export interface PurchaseRequest {
  vendorId: string;
  purchaseDate: string;
  invoiceNumber?: string;
  notes?: string;
  items: PurchaseItemRequest[];
}

export interface PurchaseItem extends Omit<PurchaseItemRequest, 'lotNumber' | 'expiryDate'> {
  id: string;
  materialName: string;
  sku: string;
  lineTotal: number;
  lotNumber?: string | null;
  expiryDate?: string | null;
}

export interface Purchase {
  id: string;
  vendorId: string;
  vendorName: string;
  purchaseDate: string;
  invoiceNumber: string | null;
  total: number;
  notes: string | null;
  items: PurchaseItem[];
  createdAt: string;
}
