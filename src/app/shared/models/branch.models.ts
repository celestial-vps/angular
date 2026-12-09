export interface BranchWarehouse {
  id: string;
  code: string;
  name: string;
  active: boolean;
  isPosDefault: boolean;
}

export interface StoreBranch {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  timezone: string;
  active: boolean;
  warehouses: BranchWarehouse[];
}

export interface BranchRequest {
  code: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  timezone?: string;
  active?: boolean;
}
