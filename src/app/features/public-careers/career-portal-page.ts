import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

interface CareerOpening { id: string; title: string; department: string; employmentType: string; description: string; openingDate: string; closingDate: string | null; }
interface ApiEnvelope<T> { message: string; data: T; }

@Component({
  selector: 'app-career-portal-page',
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <main class="career-page">
      <header class="career-header"><a routerLink="/login" class="brand">KASIR<span>.</span></a><span>PORTAL KARIER</span><h1>Temukan peran berikutnya</h1><p>Lihat lowongan aktif dan kirim lamaran secara langsung.</p></header>
      @if (error()) { <p class="notice error" role="alert">{{ error() }}</p> }
      @if (application(); as submitted) { <section class="card submitted"><span class="success-icon">✓</span><h2>Lamaran diterima</h2>@if (submitted.trackingToken) { <p>Simpan referensi dan token berikut untuk memeriksa status lamaran.</p><dl><dt>Referensi</dt><dd>{{ submitted.reference }}</dd><dt>Token pelacakan</dt><dd><code>{{ submitted.trackingToken }}</code></dd></dl><p class="privacy-note">Token hanya ditampilkan sekali. Simpan di tempat aman.</p> } @else { <p>Lamaran Anda sudah diterima. Tim rekrutmen akan meninjau data yang dikirim.</p> }<button type="button" (click)="application.set(null)">Kembali ke lowongan</button></section> }
      @else {
        <section class="card openings"><div class="section-heading"><div><span class="eyebrow">LOWONGAN AKTIF</span><h2>Peluang kerja</h2></div><button type="button" class="quiet" (click)="loadOpenings()" [disabled]="loading()">Muat ulang</button></div>
          @if (loading()) { <p class="empty">Memuat lowongan…</p> } @else if (!openings().length) { <p class="empty">Belum ada lowongan aktif saat ini.</p> } @else { <div class="opening-grid">@for (opening of openings(); track opening.id) { <article class="opening"><div><span class="pill">{{ employmentLabel(opening.employmentType) }}</span><small>{{ opening.department }}</small></div><h3>{{ opening.title }}</h3><p>{{ opening.description }}</p><footer><span>{{ opening.closingDate ? 'Ditutup ' + (opening.closingDate | date:'mediumDate') : 'Terbuka sampai terpenuhi' }}</span><button type="button" (click)="choose(opening)">Lamar</button></footer></article> }</div> }
        </section>
        @if (selected(); as opening) { <section class="card apply-card"><div class="section-heading"><div><span class="eyebrow">FORMULIR LAMARAN</span><h2>{{ opening.title }}</h2></div><button type="button" class="quiet" (click)="selected.set(null)">Tutup</button></div>
          <form (ngSubmit)="apply()"><div class="form-grid"><label>Nama lengkap<input name="fullName" required maxlength="160" [(ngModel)]="fullName" /></label><label>Email<input name="email" type="email" required maxlength="254" [(ngModel)]="email" /></label><label>Nomor telepon<input name="phone" type="tel" maxlength="30" [(ngModel)]="phone" /></label></div>
            <label class="consent"><input name="privacyConsent" type="checkbox" required [(ngModel)]="privacyConsent" /><span>Saya setuju data yang saya kirim digunakan untuk proses rekrutmen dan memahami bahwa data akan ditangani sesuai kebijakan privasi perusahaan.</span></label>
            <label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" [(ngModel)]="website" /></label>
            <button type="submit" [disabled]="saving() || !privacyConsent">{{ saving() ? 'Mengirim…' : 'Kirim lamaran' }}</button>
          </form>
        </section> }
      }
      <section class="card tracking"><div><span class="eyebrow">SUDAH MELAMAR?</span><h2>Periksa status lamaran</h2><p>Gunakan token pelacakan yang diberikan setelah mengirim lamaran.</p></div><form (ngSubmit)="track()"><label>Token pelacakan<input name="trackingToken" required minlength="43" maxlength="43" [(ngModel)]="trackingToken" /></label><button type="submit" [disabled]="trackingLoading()">{{ trackingLoading() ? 'Memeriksa…' : 'Periksa status' }}</button></form>
        @if (tracked(); as status) { <div class="tracking-result"><strong>{{ status.reference }} · {{ status.openingTitle || 'Lowongan' }}</strong><span>Status: {{ stageLabel(status.stage) }}</span><small>Dikirim {{ status.appliedAt | date:'medium' }}</small></div> }
      </section>
      <footer class="page-footer"><a routerLink="/login">Masuk sebagai pengguna aplikasi</a><span>Data lamaran hanya dapat diakses oleh tim rekrutmen.</span></footer>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:#f3f6fb;color:#192437}.career-page{max-width:1080px;margin:auto;padding:28px 22px 50px}.career-header{text-align:center;padding:28px 0 34px}.brand{display:block;margin:0 auto 32px;color:#17243c;font-size:20px;font-weight:800;text-decoration:none}.brand span{color:#315efb}.career-header>span,.eyebrow{font-size:10px;letter-spacing:.14em;font-weight:800;color:#315efb}.career-header h1{font-size:clamp(30px,5vw,46px);margin:10px 0}.career-header p,.section-heading p,.tracking p{color:#6a7890}.card{background:#fff;border:1px solid #e0e6ef;border-radius:18px;padding:24px;margin-bottom:18px;box-shadow:0 10px 32px #1b31520a}.section-heading{display:flex;justify-content:space-between;align-items:center;gap:15px;margin-bottom:18px}.section-heading h2,.tracking h2,.submitted h2{margin:5px 0;font-size:22px}.opening-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}.opening{border:1px solid #e5eaf2;border-radius:13px;padding:17px;display:flex;flex-direction:column;min-height:210px}.opening>div{display:flex;justify-content:space-between;align-items:center;gap:8px}.opening small{color:#78859a}.pill{background:#eef3ff;color:#3151aa;border-radius:20px;padding:5px 9px;font-size:11px}.opening h3{margin:17px 0 6px}.opening p{color:#6a7890;line-height:1.5;font-size:13px;white-space:pre-wrap;flex:1}.opening footer{display:flex;justify-content:space-between;align-items:center;gap:10px;color:#78859a;font-size:12px}.opening button,.card form>button,.submitted button{border:0;border-radius:9px;background:#315efb;color:#fff;padding:10px 15px;font-weight:650;cursor:pointer}.quiet{border:1px solid #dce3ed;border-radius:8px;background:#fff;color:#4d5b72;padding:8px 11px;cursor:pointer}.apply-card form{display:grid;gap:16px}.form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:13px}.form-grid label,.tracking form label{display:grid;gap:7px;color:#536079;font-size:12px;font-weight:650}.form-grid input,.tracking input{width:100%;min-height:42px;border:1px solid #d6dfeb;border-radius:9px;padding:9px 11px;font:inherit}.consent{display:flex;align-items:flex-start;gap:9px;color:#64728a;font-size:13px;line-height:1.45}.consent input{margin-top:3px}.trap{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}.tracking{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:end}.tracking form{display:flex;gap:10px;align-items:end}.tracking form label{flex:1}.tracking-result{grid-column:1/-1;border-radius:11px;background:#eef6ff;padding:14px;display:grid;gap:5px;color:#335185}.tracking-result small{color:#66758e}.submitted{text-align:center;max-width:650px;margin:0 auto 18px}.success-icon{display:inline-grid;place-items:center;border-radius:50%;width:46px;height:46px;background:#e7f7ed;color:#27804a;font-size:24px}.submitted dl{display:grid;grid-template-columns:150px 1fr;text-align:left;gap:8px;padding:15px;background:#f7f9fc;border-radius:11px}.submitted dt{color:#6b7890}.submitted dd{margin:0;overflow-wrap:anywhere;font-weight:650}.privacy-note,.page-footer{color:#758198;font-size:12px}.notice{padding:12px 15px;border-radius:10px}.notice.error{background:#fff0ed;color:#a93427}.empty{text-align:center;padding:20px;color:#758198}.page-footer{display:flex;justify-content:space-between;gap:12px;padding:4px}.page-footer a{color:#3151aa}@media(max-width:650px){.career-page{padding:12px}.card{padding:17px}.tracking{grid-template-columns:1fr}.tracking form{align-items:stretch;flex-direction:column}.tracking-result{grid-column:auto}.page-footer{flex-direction:column}}
  `],
})
export class CareerPortalPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly openings = signal<CareerOpening[]>([]);
  protected readonly selected = signal<CareerOpening | null>(null);
  protected readonly application = signal<{ reference: string; trackingToken?: string; appliedAt?: string } | null>(null);
  protected readonly tracked = signal<{ reference: string; openingTitle: string; stage: string; appliedAt: string } | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly trackingLoading = signal(false);
  protected readonly error = signal('');
  protected fullName = '';
  protected email = '';
  protected phone = '';
  protected privacyConsent = false;
  protected website = '';
  protected trackingToken = '';

  ngOnInit(): void { this.loadOpenings(); }

  protected loadOpenings(): void {
    this.loading.set(true); this.error.set('');
    this.http.get<ApiEnvelope<CareerOpening[]>>('/api/v1/public/careers/openings').subscribe({
      next: (result) => { this.openings.set(result.data); this.loading.set(false); },
      error: () => { this.error.set('Lowongan belum dapat dimuat. Coba lagi nanti.'); this.loading.set(false); },
    });
  }

  protected choose(opening: CareerOpening): void { this.selected.set(opening); this.error.set(''); }

  protected apply(): void {
    const opening = this.selected();
    if (!opening || !this.privacyConsent) return;
    this.saving.set(true); this.error.set('');
    this.http.post<ApiEnvelope<{ reference: string; trackingToken?: string; appliedAt?: string }>>('/api/v1/public/careers/applications', {
      openingId: opening.id, fullName: this.fullName.trim(), email: this.email.trim(), phone: this.phone.trim() || undefined,
      privacyConsent: this.privacyConsent, website: this.website,
    }).subscribe({
      next: (result) => { this.application.set(result.data); this.saving.set(false); },
      error: (error) => { this.error.set(error.error?.message || 'Lamaran gagal dikirim. Periksa data dan coba lagi.'); this.saving.set(false); },
    });
  }

  protected track(): void {
    this.trackingLoading.set(true); this.error.set(''); this.tracked.set(null);
    this.http.get<ApiEnvelope<{ reference: string; openingTitle: string; stage: string; appliedAt: string }>>(`/api/v1/public/careers/applications/${encodeURIComponent(this.trackingToken.trim())}`).subscribe({
      next: (result) => { this.tracked.set(result.data); this.trackingLoading.set(false); },
      error: (error) => { this.error.set(error.error?.message || 'Token tidak valid atau lamaran tidak ditemukan.'); this.trackingLoading.set(false); },
    });
  }

  protected employmentLabel(value: string): string {
    return ({ permanent: 'Tetap', contract: 'Kontrak', part_time: 'Paruh waktu', intern: 'Magang' } as Record<string, string>)[value] ?? value;
  }

  protected stageLabel(value: string): string {
    return ({ applied: 'Lamaran diterima', screening: 'Seleksi awal', interview: 'Wawancara', offer: 'Penawaran', hired: 'Diterima', rejected: 'Tidak dilanjutkan' } as Record<string, string>)[value] ?? value;
  }
}
