import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface IntegrationApiKey { id: string; name: string; keyPrefix: string; scopes: string[]; rateLimitPerMinute: number; lastUsedAt: string | null; expiresAt: string | null; revokedAt: string | null; createdAt: string; }
export interface IntegrationWebhook { id: string; name: string; url: string; events: string[]; active: boolean; createdAt: string; }
export interface WebhookDelivery { id: string; endpointId: string | null; endpointName: string | null; eventName: string; status: 'pending' | 'delivered' | 'failed'; attempts: number; responseStatus: number | null; responseExcerpt: string | null; nextAttemptAt: string; deliveredAt: string | null; createdAt: string; }
export interface CourierWebhookEvent { id: string; provider: string; eventKey: string; providerShipmentId: string | null; providerTrackingId: string | null; providerStatus: string | null; status: 'received' | 'processed' | 'unmatched' | 'failed'; errorMessage: string | null; receivedAt: string; processedAt: string | null; }
export interface IntegrationStatus { activeApiKeys: number; activeWebhooks: number; pendingDeliveries: number; scheduledMarketplaceImports: number; failedMarketplaceImports: number; marketplaceOrdersAwaitingReview: number; marketplaceAdapterConfigured: boolean; webhookDeliveriesLastHour: number; webhookHourlyAverage: number; webhookVolumeAnomaly: boolean; marketplace: { enabled: boolean; provider: string; apiVersion: string | null; timeoutMs: number; retryAttempts: number }; courier: { enabled: boolean; provider: string; apiVersion: string | null; timeoutMs: number; retryAttempts: number }; }
@Injectable({ providedIn: 'root' })
export class IntegrationsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/integrations';
  status(): Observable<IntegrationStatus> { return this.http.get<IntegrationStatus>(`${this.base}/status`); }
  apiKeys(): Observable<IntegrationApiKey[]> { return this.http.get<IntegrationApiKey[]>(`${this.base}/api-keys`); }
  createApiKey(input: { name: string; scopes: string[]; rateLimitPerMinute: number; expiresAt?: string | null }): Observable<{ id: string; name: string; key: string; keyPrefix: string }> { return this.http.post<{ id: string; name: string; key: string; keyPrefix: string }>(`${this.base}/api-keys`, input); }
  revokeApiKey(id: string): Observable<unknown> { return this.http.delete(`${this.base}/api-keys/${id}`); }
  webhooks(): Observable<IntegrationWebhook[]> { return this.http.get<IntegrationWebhook[]>(`${this.base}/webhooks`); }
  createWebhook(input: { name: string; url: string; events: string[] }): Observable<IntegrationWebhook & { secret: string }> { return this.http.post<IntegrationWebhook & { secret: string }>(`${this.base}/webhooks`, input); }
  updateWebhook(id: string, input: Partial<Pick<IntegrationWebhook, 'name' | 'url' | 'events' | 'active'>>): Observable<unknown> { return this.http.patch(`${this.base}/webhooks/${id}`, input); }
  deliveries(): Observable<WebhookDelivery[]> { return this.http.get<WebhookDelivery[]>(`${this.base}/deliveries`); }
  retryDelivery(id: string): Observable<unknown> { return this.http.post(`${this.base}/deliveries/${id}/retry`, {}); }
  carrierEvents(): Observable<CourierWebhookEvent[]> { return this.http.get<CourierWebhookEvent[]>(`${this.base}/carrier-events`, { params: { limit: 200 } }); }
  replayCarrierEvent(id: string): Observable<unknown> { return this.http.post(`${this.base}/carrier-events/${id}/replay`, {}); }
}
