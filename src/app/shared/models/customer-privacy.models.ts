export type CustomerPrivacyRequestType = 'access' | 'erasure';
export type CustomerMarketingChannel = 'email' | 'sms' | 'whatsapp';

export interface CustomerMarketingPreferences {
  preferences: Record<CustomerMarketingChannel, { enabled: boolean; changedAt: string | null }>;
  history: Array<{
    id: string;
    channel: CustomerMarketingChannel;
    previousConsent: boolean;
    newConsent: boolean;
    source: string;
    createdAt: string;
  }>;
}
export type CustomerPrivacyRequestStatus = 'submitted' | 'approved' | 'rejected' | 'completed';

export interface CustomerPrivacyRequest {
  id: string;
  customerId?: string;
  customerName?: string;
  requestType: CustomerPrivacyRequestType;
  status: CustomerPrivacyRequestStatus;
  reason: string | null;
  decisionNote?: string | null;
  reviewedAt?: string | null;
  lastExportedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

export interface CustomerPrivacyRequestPage {
  data: CustomerPrivacyRequest[];
  pagination: { page: number; limit: number; total: number };
}

export type CustomerPrivacyDataCategory =
  | 'customer_profiles'
  | 'support_content'
  | 'marketing_preferences';

export interface CustomerPrivacyRetentionPolicy {
  dataCategory: CustomerPrivacyDataCategory;
  retentionDays: number;
  legalBasis: string;
  enabled: boolean;
  updatedAt?: string;
}

export interface CustomerPrivacyRetentionCandidate {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  lastProfileUpdate: string;
  lastSaleAt: string | null;
}

export interface CustomerPrivacyRetentionCandidates {
  enabled: boolean;
  retentionDays: number | null;
  data: CustomerPrivacyRetentionCandidate[];
  supportContent: {
    enabled: boolean;
    retentionDays: number | null;
    data: CustomerSupportRetentionCandidate[];
  };
  marketingPreferences: {
    enabled: boolean;
    supported: boolean;
    data: unknown[];
  };
}

export interface CustomerSupportRetentionCandidate {
  id: string;
  subject: string;
  status: 'resolved' | 'closed';
  lastActivity: string;
  requesterId: string;
  messageCount: number;
}

export interface CustomerPrivacyExport {
  exportedAt: string;
  profile: Record<string, unknown> | null;
  addresses?: unknown[];
  marketingPreferences?: unknown[];
  sales: unknown[];
  saleItems: unknown[];
  returns: unknown[];
  loyalty: unknown[];
  storeCredit: unknown[];
  notice: string;
}
