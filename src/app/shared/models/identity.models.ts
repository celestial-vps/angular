export interface User {
  id: number | string;
  name: string;
  email: string;
  role: string;
  phone?: string | null;
  employeeCode?: string | null;
  territory?: string | null;
  commissionRate?: number | null;
  maxTransactionAmount?: number | null;
  imageId?: string | null;
  imageUrl?: string | null;
  branchIds?: string[];
  active: boolean;
}

export interface UserBranchAccessHistory {
  id: string;
  targetUserId: string;
  actorUserId: string | null;
  action: 'assigned' | 'updated';
  previousBranchIds: string[];
  newBranchIds: string[];
  changeReason: string;
  createdAt: string;
}

export type BranchPermissionAction = 'view' | 'approve' | 'change' | 'export';

export interface UserBranchPermission {
  branchId: string;
  branchCode?: string;
  branchName?: string;
  configured: boolean;
  actions: BranchPermissionAction[];
}

export interface CustomerAccountProfile {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  loyaltyPoints: number;
  membershipTier: 'standard' | 'silver' | 'gold' | 'platinum';
  storeCreditBalance?: number | string;
}

export interface CustomerStoreCreditHistory {
  balance: number | string;
  transactions: Array<{
    id: string;
    transactionType: 'credit' | 'redeem' | 'reverse';
    amount: number | string;
    balanceAfter: number | string;
    saleId: string | null;
    saleReturnId: string | null;
    createdAt: string;
  }>;
}

export interface CustomerAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  province: string | null;
  postalCode: string | null;
  notes: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerLoyaltyHistory {
  balance: number;
  membershipTier: 'standard' | 'silver' | 'gold' | 'platinum';
  transactions: Array<{
    id: string;
    transactionType: 'earn' | 'redeem' | 'reverse' | 'expire';
    points: number;
    description: string;
    saleId: string | null;
    createdAt: string;
  }>;
}

export interface CustomerOrderSchedule {
  id: string;
  name: string;
  frequency: 'weekly' | 'monthly';
  intervalCount: number;
  items: Array<{ productId: string; quantity: number }>;
  active: boolean;
  nextRunAt: string;
}

export interface CustomerOrderDraft {
  id: string;
  scheduleId: string;
  customerId: string;
  scheduledFor: string;
  items: Array<{ productId: string; quantity: number }>;
  status: 'pending' | 'reviewed';
  createdAt: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType?: string;
  expiresIn?: number;
}

export interface SessionResponse {
  user: User;
  tokens: TokenPair;
}

export interface MfaChallenge {
  mfaRequired: true;
  challengeToken: string;
}

export type LoginResult = SessionResponse | MfaChallenge;

export interface UserCreateRequest {
  name: string;
  email: string;
  password: string;
  role: string;
  phone?: string | null;
  employeeCode?: string | null;
  territory?: string | null;
  commissionRate?: number | null;
  maxTransactionAmount?: number | null;
  branchIds?: string[];
  changeReason?: string;
}

export interface UserUpdateRequest {
  name?: string;
  email?: string;
  role?: string;
  active?: boolean;
  phone?: string | null;
  employeeCode?: string | null;
  territory?: string | null;
  commissionRate?: number | null;
  maxTransactionAmount?: number | null;
  branchIds?: string[];
  changeReason?: string;
}

export interface UserRole {
  id: string;
  code: string;
  name: string;
  permissions: string[];
  active: boolean;
}

export interface UserRoleUpdateRequest {
  name?: string;
  permissions?: string[];
  changeReason?: string;
  active?: boolean;
}

export interface UserRoleCreateRequest {
  code: string;
  name: string;
  permissions?: string[];
  changeReason?: string;
  active?: boolean;
}
