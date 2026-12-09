export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  customerCode?: string | null;
  customerType?: 'individual' | 'business' | null;
  companyName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  loyaltyPoints?: number;
  membershipTier?: 'standard' | 'silver' | 'gold' | 'platinum';
  storeCreditBalance?: number | string;
  creditLimit?: number | string | null;
  creditTermDays?: number;
  imageId?: string | null;
  imageUrl?: string | null;
  salesmanId: string;
  salesmanName?: string;
  active: boolean;
}

export type CustomerWrite = Omit<
  Customer,
  'id' | 'salesmanName' | 'imageId' | 'imageUrl'
>;
