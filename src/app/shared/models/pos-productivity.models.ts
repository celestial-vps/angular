export interface PosHourlyTarget {
  id: string;
  branchId: string;
  branchName?: string;
  targetDate: string;
  hourOfDay: number;
  targetAmount: number | string;
  actualAmount: number | string;
  attainmentPercent: number | string | null;
}

export interface PosCommissionRule {
  id: string;
  name: string;
  branchId: string | null;
  ratePercent: number | string;
  effectiveFrom: string;
  effectiveTo: string | null;
  active: boolean;
}

export interface PosCommissionCredit {
  id: string;
  ruleId: string;
  ruleName?: string;
  saleId: string;
  userId: string;
  staffName?: string;
  saleAmount: number | string;
  sharePercent: number | string;
  commissionAmount: number | string;
  calculatedAt: string;
}

export interface PosLogbookEntry {
  id: string;
  branchId: string;
  branchName?: string;
  registerId: string | null;
  entryType: string;
  severity: 'normal' | 'attention' | 'urgent';
  note: string;
  reference: string | null;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
}

export interface PosReviewTask {
  id: string;
  branchId: string;
  branchName?: string;
  taskType: string;
  title: string;
  details: string | null;
  subjectUserId: string | null;
  subjectName?: string;
  assignedTo: string | null;
  assigneeName?: string;
  dueAt: string | null;
  status: 'open' | 'in_review' | 'completed' | 'dismissed';
  decisionNote?: string | null;
  createdAt: string;
}

export interface PosPrivateCoaching {
  id: string;
  branchId: string;
  cashierId: string;
  cashierName?: string;
  authorId: string;
  subject: string;
  privateNote: string;
  followUpAt: string | null;
  createdAt: string;
}

export interface PosProcedureTemplate {
  id: string;
  branchId: string | null;
  code: string;
  title: string;
  category: string;
  steps: string[];
  active: boolean;
}

export interface PosCheckoutAudit {
  id: string;
  saleId: string;
  branchId: string;
  branchName?: string;
  cashierId: string;
  cashierName?: string;
  saleTotal?: number | string;
  samplingRate: number | string;
  status: 'pending' | 'passed' | 'failed' | 'waived';
  checklist: Array<{ item: string; passed: boolean; note?: string | null }>;
  findings: string | null;
  sampledAt: string;
}

export interface PosCashierReviewSchedule {
  id: string;
  branchId: string;
  branchName?: string;
  cashierId: string;
  cashierName?: string;
  reviewerId: string;
  reviewerName?: string;
  reviewDate: string;
  reviewType: string;
  notes: string | null;
  status: 'scheduled' | 'completed' | 'cancelled';
}

export interface PosTrainingGate {
  permissionKey: string;
  trainingKey: string;
  title: string;
  active: boolean;
}

export interface PosTrainingCompletion {
  id: string;
  userId: string;
  userName?: string;
  trainingKey: string;
  completedAt: string;
  expiresAt: string | null;
  note: string | null;
}

export type PosShiftChecklistPhase = 'opening' | 'closing';

export interface PosShiftChecklistItemDefinition {
  key: string;
  label: string;
  required: boolean;
}

export interface PosShiftChecklistTemplate {
  id: string;
  branchId: string | null;
  phase: PosShiftChecklistPhase;
  code: string;
  title: string;
  version: number;
  items: PosShiftChecklistItemDefinition[];
  active: boolean;
  effectiveFrom: string;
}

export interface PosShiftChecklistCompletionItem {
  id: string;
  shiftId: string;
  branchId: string;
  templateId: string;
  templateVersion: number;
  phase: PosShiftChecklistPhase;
  itemKey: string;
  itemLabel: string;
  required: boolean;
  completed: boolean;
  note: string | null;
  recordedBy: string;
  completedBy: string | null;
  recordedAt: string;
  completedAt: string | null;
}

export interface PosShiftChecklistCompletion {
  shiftId: string;
  branchId: string;
  templateId: string;
  templateVersion: number;
  phase: PosShiftChecklistPhase;
  completedItems: number;
  totalItems: number;
  items: PosShiftChecklistCompletionItem[];
}

export interface PosShiftChecklistCompliance {
  branchId: string;
  branchName: string;
  reportDate: string;
  phase: PosShiftChecklistPhase;
  shiftCount: number;
  coveredShifts: number;
  checklistCount: number;
  totalItems: number;
  completedItems: number;
  requiredItems: number;
  completedRequiredItems: number;
  compliantShifts: number;
  compliancePercent: number | string | null;
  itemCompletionPercent: number | string | null;
}
