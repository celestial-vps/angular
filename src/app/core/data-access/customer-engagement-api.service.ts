import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { CustomerSaleSurvey, CustomerStockSubscription, CustomerWishlistItem, CompatibleProduct, CustomerWishlistShare, SharedCustomerWishlist } from '../../shared/models/customer-engagement.models';

@Injectable({ providedIn: 'root' })
export class CustomerEngagementApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/customer-engagement';

  getWishlist() { return this.http.get<CustomerWishlistItem[]>(`${this.baseUrl}/wishlist`); }
  addWishlist(productId: string) { return this.http.post<CustomerWishlistItem>(`${this.baseUrl}/wishlist`, { productId }); }
  removeWishlist(productId: string) { return this.http.delete<{ removed: boolean }>(`${this.baseUrl}/wishlist/${productId}`); }
  createWishlistShare() { return this.http.post<CustomerWishlistShare>(`${this.baseUrl}/wishlist/shares`, {}); }
  revokeWishlistShare(id: string) { return this.http.delete<{ revoked: boolean }>(`${this.baseUrl}/wishlist/shares/${id}`); }
  getSharedWishlist(token: string) { return this.http.get<SharedCustomerWishlist>(`${this.baseUrl}/wishlist/shared/${token}`); }
  getStockSubscriptions() { return this.http.get<CustomerStockSubscription[]>(`${this.baseUrl}/stock-subscriptions`); }
  subscribeToStock(productId: string) { return this.http.post<CustomerStockSubscription>(`${this.baseUrl}/stock-subscriptions`, { productId }); }
  cancelStockSubscription(productId: string) { return this.http.delete<{ cancelled: boolean }>(`${this.baseUrl}/stock-subscriptions/${productId}`); }
  getRecommendations(productId: string) { return this.http.get<CompatibleProduct[]>(`${this.baseUrl}/products/${productId}/recommendations`); }
  getSurveys() { return this.http.get<CustomerSaleSurvey[]>(`${this.baseUrl}/surveys`); }
  submitSurvey(input: { saleId: string; rating: number; reason?: string }) {
    return this.http.post<CustomerSaleSurvey>(`${this.baseUrl}/surveys`, input);
  }
}
