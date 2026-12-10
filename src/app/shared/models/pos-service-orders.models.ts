export type ServiceTicketStatus = 'open' | 'in_progress' | 'waiting_customer' | 'ready' | 'completed' | 'cancelled';
export type ServiceStepStatus = 'pending' | 'in_progress' | 'blocked' | 'completed' | 'skipped';
export type RentalStatus = 'rented' | 'returned' | 'damaged' | 'lost' | 'cancelled';
export type LayawayStatus = 'active' | 'ready_for_pickup' | 'collected' | 'cancelled';
export type SpecialOrderStatus = 'requested' | 'quoted' | 'approved' | 'ordered' | 'received' | 'fulfilled' | 'cancelled';

export interface PosServiceTicket {
  id: string;
  branchId: string;
  ticketNumber: string;
  instructionTemplateId: string | null;
  customerId: string | null;
  productId: string | null;
  serialNumber?: string | null;
  title: string;
  description?: string | null;
  status: ServiceTicketStatus;
  scheduledDueAt: string | null;
  delayReason?: string | null;
  estimatedCost: number | string;
  actualCost: number | string;
  customerConfiguration: Record<string, unknown>;
  configurationApprovalRequired: boolean;
  configurationApprovalStatus: 'not_required' | 'pending' | 'approved' | 'rejected';
  configurationDecisionNote?: string | null;
  createdAt: string;
}

export interface PosServiceTicketReport {
  view: 'all' | 'open' | 'overdue';
  summary: {
    openCount: number;
    overdueCount: number;
  };
  costSummaryByCategory: PosServiceTicketCategoryCostSummary[];
  tickets: PosServiceTicket[];
}

export interface PosServiceTicketCategoryCostSummary {
  productCategory: string;
  openTicketCount: number;
  overdueTicketCount: number;
  openEstimatedCost: number | string;
  openActualCost: number | string;
  overdueEstimatedCost: number | string;
  overdueActualCost: number | string;
}

export interface PosServiceInstructionTemplateStep {
  id?: string;
  position?: number;
  componentName: string;
  workDescription: string;
  dueOffsetHours: number | null;
}

export interface PosServiceInstructionTemplate {
  id: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  steps: PosServiceInstructionTemplateStep[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PosServiceTicketStep {
  id: string;
  ticketId: string;
  componentName: string;
  workDescription: string;
  status: ServiceStepStatus;
  scheduledDueAt: string | null;
  delayReason: string | null;
  assignedTo: string | null;
  notes: string | null;
  completedAt: string | null;
}

export interface PosRental {
  id: string;
  customerId: string;
  customerName?: string;
  productId: string;
  productName?: string;
  sku?: string;
  locationId: string;
  quantity: number | string;
  depositAmount: number | string;
  dueAt: string;
  conditionBefore: Record<string, unknown>;
  conditionAfter: Record<string, unknown> | null;
  status: RentalStatus;
  returnNote: string | null;
  checkedOutAt: string;
  returnedAt: string | null;
}

export interface PosLayawayScheduleItem {
  id: string;
  dueOn: string;
  amount: number | string;
  paidAmount: number | string;
  status: 'pending' | 'partial' | 'paid';
}

export interface PosLayawayLine {
  productId: string;
  productName?: string;
  quantity: number | string;
  unitPrice: number | string;
  lineTotal: number | string;
}

export interface PosLayaway {
  id: string;
  customerId: string;
  customerName?: string;
  locationId: string;
  totalAmount: number | string;
  paidAmount: number | string;
  status: LayawayStatus;
  createdAt: string;
  schedule: PosLayawayScheduleItem[];
  lines: PosLayawayLine[];
}

export interface PosSpecialOrder {
  id: string;
  customerId: string | null;
  customerName?: string | null;
  productId: string;
  productName?: string;
  sku?: string;
  vendorId: string;
  vendorName?: string;
  quantity: number | string;
  quotedPrice: number | string | null;
  expectedAt: string | null;
  status: SpecialOrderStatus;
  notes: string | null;
  createdAt: string;
}
