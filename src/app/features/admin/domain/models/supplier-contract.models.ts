export interface SupplierContractLine {
  id: string;
  itemType: 'product' | 'raw-material';
  unitCost: number | string;
  productId: string | null;
  rawMaterialId: string | null;
  product?: { id: string; sku: string; name: string; unit: string } | null;
  rawMaterial?: { id: string; sku: string; name: string; unit: string } | null;
}

export interface SupplierContract {
  id: string;
  vendorId: string;
  contractNumber: string;
  title: string;
  startDate: string;
  endDate: string;
  paymentTermDays: number;
  notes: string | null;
  status: 'draft' | 'active' | 'cancelled';
  renewalDue: boolean;
  vendor?: { id: string; name: string };
  items: SupplierContractLine[];
}
