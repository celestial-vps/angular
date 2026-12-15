import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';

type Segment = 'champions' | 'loyal' | 'new' | 'at_risk' | 'dormant' | 'promising';
type Channel = 'email' | 'sms' | 'whatsapp';
interface Campaign { id: string; name: string; segment: Segment; channel: Channel; message: string; offerType: 'percent' | 'amount'; offerValue: number; minimumSubtotal: number; couponCode: string; startsAt: string; endsAt: string; audienceCount: number; status: 'draft' | 'active' | 'ended'; promotionId: string | null; conversions: number; uniqueCustomers: number; attributedSales: number; }
interface AudiencePreview { eligibleCount: number; customers?: Array<{ id: string; name: string; customerCode: string; email: string | null; phone: string | null; segment: Segment }> }
const localDateTime = (offsetDays: number): string => { const value = new Date(); value.setDate(value.getDate() + offsetDays); value.setMinutes(value.getMinutes() - value.getTimezoneOffset()); return value.toISOString().slice(0, 16); };

@Component({
  selector: 'app-crm-campaigns-page',
  standalone: true,
  imports: [FormsModule, DatePipe, DecimalPipe, UiAdminShell],
  templateUrl: './crm-campaigns-page.html',
  styleUrl: './crm-campaigns-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CrmCampaignsPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/crm/campaigns';
  protected readonly campaigns = signal<Campaign[]>([]);
  protected readonly preview = signal<AudiencePreview | null>(null);
  protected readonly audience = signal<AudiencePreview | null>(null);
  protected readonly audienceCampaignName = signal('');
  protected readonly name = signal('');
  protected readonly segment = signal<Segment>('champions');
  protected readonly channel = signal<Channel>('email');
  protected readonly message = signal('');
  protected readonly offerType = signal<'percent' | 'amount'>('percent');
  protected readonly offerValue = signal<number | null>(10);
  protected readonly minimumSubtotal = signal<number | null>(0);
  protected readonly couponCode = signal('');
  protected readonly startsAt = signal(localDateTime(0));
  protected readonly endsAt = signal(localDateTime(7));
  protected readonly busy = signal(false);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly segments: Array<{ id: Segment; label: string }> = [
    { id: 'champions', label: 'Champions · pelanggan terbaik' }, { id: 'loyal', label: 'Loyal · pelanggan setia' },
    { id: 'new', label: 'New · pelanggan baru' }, { id: 'at_risk', label: 'At Risk · berisiko berhenti' },
    { id: 'dormant', label: 'Dormant · lama tidak berbelanja' }, { id: 'promising', label: 'Promising · berpotensi tumbuh' },
  ];

  ngOnInit(): void { this.load(); }
  protected load(): void {
    this.loading.set(true);
    this.http.get<Campaign[]>(this.baseUrl).pipe(finalize(() => this.loading.set(false))).subscribe({ next: (rows) => this.campaigns.set(rows), error: (error) => this.fail(error, 'Kampanye CRM tidak dapat dimuat.') });
  }
  protected previewAudience(): void {
    this.error.set(''); this.preview.set(null);
    this.http.post<AudiencePreview>(`${this.baseUrl}/audience/preview`, { segment: this.segment(), channel: this.channel() }).subscribe({ next: (result) => this.preview.set(result), error: (error) => this.fail(error, 'Audiens tidak dapat dihitung.') });
  }
  protected create(): void {
    this.error.set(''); this.success.set('');
    if (!this.preview()) { this.error.set('Hitung audiens yang memberi persetujuan terlebih dahulu.'); return; }
    this.busy.set(true);
    const body = {
      name: this.name(), segment: this.segment(), channel: this.channel(), message: this.message(),
      offerType: this.offerType(), offerValue: this.offerValue(), minimumSubtotal: this.minimumSubtotal() ?? 0,
      couponCode: this.couponCode(), startsAt: new Date(this.startsAt()).toISOString(), endsAt: new Date(this.endsAt()).toISOString(),
    };
    this.http.post<Campaign>(this.baseUrl, body).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (campaign) => { this.success.set(`Draft kampanye dibuat untuk ${campaign.audienceCount} pelanggan yang menyetujui ${campaign.channel}.`); this.name.set(''); this.message.set(''); this.couponCode.set(''); this.preview.set(null); this.load(); },
      error: (error) => this.fail(error, 'Draft kampanye tidak dapat dibuat.'),
    });
  }
  protected activate(campaign: Campaign): void {
    if (!window.confirm(`Aktifkan kupon ${campaign.couponCode} untuk POS? Pesan kampanye tidak dikirim otomatis.`)) return;
    this.busy.set(true);
    this.http.post<Campaign>(`${this.baseUrl}/${campaign.id}/activate`, {}).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.success.set(`Kupon ${campaign.couponCode} aktif di POS. Distribusikan pesan melalui kanal yang dipilih.`); this.load(); },
      error: (error) => this.fail(error, 'Kampanye tidak dapat diaktifkan.'),
    });
  }
  protected viewAudience(campaign: Campaign): void {
    this.http.get<{ campaign: string; segment: Segment; channel: Channel; customers: AudiencePreview['customers'] }>(`${this.baseUrl}/${campaign.id}/audience`).subscribe({
      next: (result) => { const customers = result.customers ?? []; this.audience.set({ eligibleCount: customers.length, customers }); this.audienceCampaignName.set(result.campaign); },
      error: (error) => this.fail(error, 'Daftar audiens tidak dapat dimuat.'),
    });
  }
  protected segmentLabel(id: Segment): string { return this.segments.find((item) => item.id === id)?.label ?? id; }
  protected setSegment(value: string): void { this.segment.set(value as Segment); this.preview.set(null); }
  protected setChannel(value: string): void { this.channel.set(value as Channel); this.preview.set(null); }
  protected setOfferType(value: string): void { this.offerType.set(value as 'percent' | 'amount'); }
  protected fail(error: { error?: { message?: string } }, fallback: string): void { this.error.set(error?.error?.message ?? fallback); }
}
