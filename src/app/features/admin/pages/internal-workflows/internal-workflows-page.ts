import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InternalWorkflowApiService } from '../../../../core/data-access/internal-workflow-api.service';
import { UiAdminShell } from '../../../../shared/ui/admin-shell/ui-admin-shell';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, UiAdminShell],
  selector: 'app-internal-workflows-page',
  templateUrl: './internal-workflows-page.html',
  styleUrl: './internal-workflows-page.scss',
})
export class InternalWorkflowsPage implements OnInit {
  private readonly api = inject(InternalWorkflowApiService);
  protected readonly tab = signal<'cases'|'prices'|'announcements'>('cases');
  protected readonly cases = signal<Array<Record<string,unknown>>>([]);
  protected readonly prices = signal<Array<Record<string,unknown>>>([]);
  protected readonly announcements = signal<Array<{id:string;title:string;body:string;read:boolean;startsAt:string}>>([]);
  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly category = signal('complaint');
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly loading = signal(false);

  ngOnInit(): void { this.load(); }
  protected selectTab(tab:'cases'|'prices'|'announcements'):void { this.tab.set(tab); this.load(); }
  protected load():void {
    this.loading.set(true); this.error.set('');
    const selected=this.tab();
    const request=selected==='cases'?this.api.cases():selected==='prices'?this.api.priceRequests():this.api.announcements();
    request.subscribe({next:(rows)=>{ if(selected==='cases')this.cases.set(rows as Array<Record<string,unknown>>); else if(selected==='prices')this.prices.set(rows as Array<Record<string,unknown>>); else this.announcements.set(rows as Array<{id:string;title:string;body:string;read:boolean;startsAt:string}>); this.loading.set(false); },error:(e:unknown)=>{this.error.set(this.message(e));this.loading.set(false);}});
  }
  protected createCase():void {
    const title=this.title().trim(),description=this.description().trim(); if(!title||!description){this.error.set('Judul dan uraian kasus wajib diisi.');return;}
    this.api.createCase({title,description,category:this.category(),priority:'normal'}).subscribe({next:()=>{this.title.set('');this.description.set('');this.notice.set('Kasus layanan berhasil dibuat.');this.load();},error:(e:unknown)=>this.error.set(this.message(e))});
  }
  protected resolveCase(id:unknown):void { if(typeof id!=='string')return; this.api.updateCase(id,{status:'resolved',resolution:'Diselesaikan melalui Pusat Layanan'}).subscribe({next:()=>{this.notice.set('Kasus ditandai selesai.');this.load();},error:(e:unknown)=>this.error.set(this.message(e))}); }
  protected decidePrice(row:Record<string,unknown>,decision:'approved'|'rejected'):void { const id=row['id'];if(typeof id!=='string')return;this.api.decidePrice(id,decision).subscribe({next:()=>{this.notice.set('Keputusan persetujuan harga tersimpan.');this.load();},error:(e:unknown)=>this.error.set(this.message(e))}); }
  protected markRead(id:string):void { this.api.acknowledgeAnnouncement(id).subscribe({next:()=>this.load(),error:(e:unknown)=>this.error.set(this.message(e))}); }
  protected setTitle(value:string):void{this.title.set(value);} protected setDescription(value:string):void{this.description.set(value);} protected setCategory(value:string):void{this.category.set(value);}
  protected asText(value:unknown):string{return value==null?'—':String(value);}
  private message(e:unknown):string { if(typeof e==='object'&&e!==null&&'error' in e){const body=(e as {error?:{message?:string}}).error;return body?.message??'Permintaan gagal diproses.';}return 'Permintaan gagal diproses.'; }
}
