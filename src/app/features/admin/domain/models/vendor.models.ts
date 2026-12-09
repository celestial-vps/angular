export interface Vendor {
  id: string;
  portalUserId?: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  active: boolean;
}
