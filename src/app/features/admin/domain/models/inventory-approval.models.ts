export type InventoryApprovalType = 'adjustment' | 'writeoff' | 'stocktake';
export type InventoryApprovalStatus = 'pending' | 'approved' | 'rejected' | 'all';

export interface InventoryApproval {
  id: string;
  requestType: InventoryApprovalType;
  payload: Record<string, unknown>;
  status: Exclude<InventoryApprovalStatus, 'all'>;
  approvalStep: number;
  requiredApprovalSteps: number;
  firstApprovedBy: string | null;
  firstApproverName?: string | null;
  firstApprovedAt: string | null;
  requestedBy: string;
  requesterName: string | null;
  decisionBy: string | null;
  deciderName: string | null;
  decisionAt: string | null;
  decisionNote: string | null;
  result: Record<string, unknown> | null;
  createdAt: string;
}

export interface InventoryApprovalPage {
  data: InventoryApproval[];
  pagination: { page: number; limit: number; total: number };
}
