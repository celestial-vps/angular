export interface CustomerWishlistItem {
  id: string;
  productId: string;
  name: string;
  sku: string;
  savedPrice: number;
  currentPrice: number;
  stock: number;
  priceDropped: boolean;
  priceIncreased: boolean;
  createdAt: string;
}

export interface SharedCustomerWishlist {
  expiresAt: string;
  items: Array<{ productId: string; name: string; sku: string; currentPrice: number | string; stock: number }>;
}

export interface CustomerWishlistShare {
  id: string;
  token: string;
  expiresAt: string;
}

export interface CustomerStockSubscription {
  id: string;
  productId: string;
  name: string;
  sku: string;
  stock: number;
  available: boolean;
  notifiedAt: string | null;
  createdAt: string;
}

export interface CompatibleProduct {
  id: string;
  name: string;
  sku: string;
  category: string;
  salePrice: number;
  stock: number;
  note: string | null;
}

export interface CustomerSaleSurvey {
  saleId: string;
  saleDate: string;
  total: number;
  rating: number | null;
  reason: string | null;
  submittedAt: string | null;
}
