export type WarrantyClaimStatus =
  | 'submitted'
  | 'inspection'
  | 'repairing'
  | 'ready'
  | 'completed'
  | 'rejected';

export interface ProductWarrantyClaim {
  id: string;
  saleId: string;
  saleItemId: string;
  customerId: string;
  customerName: string | null;
  saleCreatedAt: string | null;
  productName: string | null;
  sku: string | null;
  warrantyDays: number;
  quantity: number;
  issueDescription: string;
  status: WarrantyClaimStatus;
  resolutionNotes: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  history: Array<{
    id: string;
    fromStatus: WarrantyClaimStatus | null;
    toStatus: WarrantyClaimStatus;
    note: string | null;
    actorId: string | null;
    createdAt: string;
  }>;
}
