export interface CustomerRfmAnalytics {
  asOf: string;
  customerCount: number;
  lifetimeValueTotal: number;
  pagination: { page: number; limit: number; total: number };
  segments: Record<string, { customers: number; lifetimeValue: number }>;
  data: Array<{
    id: string;
    name: string;
    customerCode: string | null;
    lastPurchaseDate: string;
    frequency: number;
    lifetimeValue: string;
    recencyDays: number;
    recencyScore: number;
    frequencyScore: number;
    monetaryScore: number;
    rfmScore: string;
    segment: string;
  }>;
}
