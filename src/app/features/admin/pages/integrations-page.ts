import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { IntegrationsApiService, IntegrationApiKey, IntegrationStatus, IntegrationWebhook, WebhookDelivery, CourierWebhookEvent } from '../../../core/data-access/integrations-api.service';
import { UiAdminShell } from '../../../shared/ui/admin-shell/ui-admin-shell';
import { apiErrorMessage } from '../../../shared/utils/api-error-message';

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, imports: [DecimalPipe, FormsModule, UiAdminShell], selector: 'app-integrations-page', templateUrl: './integrations-page.html', styleUrl: './integrations-page.scss' })
export class IntegrationsPage implements OnInit {
  protected readonly auth = inject(AuthService); private readonly router = inject(Router); private readonly api = inject(IntegrationsApiService);
  protected readonly status = signal<IntegrationStatus | null>(null); protected readonly keys = signal<IntegrationApiKey[]>([]); protected readonly hooks = signal<IntegrationWebhook[]>([]); protected readonly deliveries = signal<WebhookDelivery[]>([]);
  protected readonly carrierEvents = signal<CourierWebhookEvent[]>([]);
  protected readonly name = signal(''); protected readonly scopes = signal('sales:read, inventory:read'); protected readonly rate = signal(120); protected readonly hookName = signal(''); protected readonly hookUrl = signal(''); protected readonly hookEvents = signal('sale.created, inventory.updated');
  protected readonly oneTimeKey = signal(''); protected readonly oneTimeSecret = signal(''); protected readonly error = signal(''); protected readonly success = signal(''); protected readonly busy = signal(false);
  ngOnInit(): void { this.refresh(); }
  protected refresh(): void { this.api.status().subscribe({ next: (x) => this.status.set(x), error: (e) => this.fail(e) }); this.api.apiKeys().subscribe({ next: (x) => this.keys.set(x), error: (e) => this.fail(e) }); this.api.webhooks().subscribe({ next: (x) => this.hooks.set(x), error: (e) => this.fail(e) }); this.api.deliveries().subscribe({ next: (x) => this.deliveries.set(x), error: (e) => this.fail(e) }); this.api.carrierEvents().subscribe({ next: (x) => this.carrierEvents.set(x), error: () => this.carrierEvents.set([]) }); }
  protected createKey(): void { this.busy.set(true); this.api.createApiKey({ name: this.name().trim(), scopes: this.scopes().split(',').map((x) => x.trim()).filter(Boolean), rateLimitPerMinute: Number(this.rate()) }).subscribe({ next: (x) => { this.oneTimeKey.set(x.key); this.name.set(''); this.busy.set(false); this.success.set('API key dibuat. Salin sekarang karena secret hanya ditampilkan satu kali.'); this.refresh(); }, error: (e) => this.fail(e) }); }
  protected createHook(): void { this.busy.set(true); this.api.createWebhook({ name: this.hookName().trim(), url: this.hookUrl().trim(), events: this.hookEvents().split(',').map((x) => x.trim()).filter(Boolean) }).subscribe({ next: (x) => { this.oneTimeSecret.set(x.secret); this.hookName.set(''); this.hookUrl.set(''); this.busy.set(false); this.success.set('Webhook dibuat. Salin secret sebelum meninggalkan halaman.'); this.refresh(); }, error: (e) => this.fail(e) }); }
  protected toggleHook(hook: IntegrationWebhook): void { this.api.updateWebhook(hook.id, { active: !hook.active }).subscribe({ next: () => this.refresh(), error: (e) => this.fail(e) }); }
  protected revoke(key: IntegrationApiKey): void { this.api.revokeApiKey(key.id).subscribe({ next: () => this.refresh(), error: (e) => this.fail(e) }); }
  protected retry(row: WebhookDelivery): void { this.api.retryDelivery(row.id).subscribe({ next: () => { this.success.set('Pengiriman webhook dicoba ulang.'); this.refresh(); }, error: (e) => this.fail(e) }); }
  protected replayCarrierEvent(row: CourierWebhookEvent): void { this.api.replayCarrierEvent(row.id).subscribe({ next: () => { this.success.set('Event kurir diproses ulang.'); this.refresh(); }, error: (e) => this.fail(e) }); }
  protected logout(): void { this.auth.logout().subscribe({ next: () => void this.router.navigate(['/login']) }); }
  protected dismissError(): void { this.error.set(''); } protected dismissSuccess(): void { this.success.set(''); }
  private fail(error: unknown): void { this.busy.set(false); this.error.set(apiErrorMessage(error, 'Permintaan integrasi gagal.')); }
}
