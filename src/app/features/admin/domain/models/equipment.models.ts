export interface Equipment {
  id: string;
  name: string;
  category: string;
  serialNumber: string | null;
  assetTag?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  purchaseDate: string | null;
  purchaseCost: number;
  warrantyUntil?: string | null;
  lastMaintenanceDate?: string | null;
  nextMaintenanceDate?: string | null;
  location: string | null;
  status: 'active' | 'maintenance' | 'disposed';
  notes: string | null;
  active: boolean;
}
