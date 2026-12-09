export interface PosCashFund {
  id: string;
  branchId: string | null;
  code: string;
  name: string;
  fixedFloat: number | string;
  balance: number | string;
  custodianId: string | null;
  active: boolean;
}

export interface PosCashFundTransaction {
  id: string;
  transactionType: 'expense' | 'replenish';
  amount: number | string;
  reference: string;
  description: string;
  receiptReference: string | null;
  balanceAfter: number | string;
  createdAt: string;
}

export interface PosCashHandoff {
  id: string;
  fromUserId: string;
  toUserId: string | null;
  safeReference: string | null;
  amount: number | string;
  status: 'pending' | 'accepted' | 'rejected';
  note: string | null;
  decisionNote: string | null;
  createdAt: string;
}

export interface PosBankStatement {
  id: string;
  accountLabel: string;
  statementReference: string;
  rowCount: number;
  matchedCount: number;
  unmatchedCount: number;
  importedAt: string;
}

export interface PosBankStatementRow {
  rowNumber: number;
  transactionDate: string;
  reference: string;
  description: string | null;
  direction: 'credit' | 'debit';
  amount: number | string;
  matchType: 'sale' | 'refund' | 'receivable' | 'payable' | 'unmatched' | 'amount_mismatch' | 'ambiguous';
  matchedId: string | null;
  expectedAmount: number | string | null;
}

export interface PickupSlot {
  id: string;
  warehouseId: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  bookedCount?: number;
  availableCapacity?: number;
  active?: boolean;
}
