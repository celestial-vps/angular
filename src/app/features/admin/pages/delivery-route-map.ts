import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, OnDestroy, OnInit, Output, ViewChild, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import * as L from 'leaflet';
import { firstValueFrom } from 'rxjs';

interface Coordinate { lat: number; lon: number; }
interface OsrmRouteResponse {
  code: string;
  message?: string;
  routes?: Array<{ distance: number; duration: number; geometry: { type: 'LineString'; coordinates: [number, number][] } }>;
}
export interface DeliveryRouteMapUpdate {
  origin: Coordinate | null;
  destination: Coordinate | null;
  stops: Coordinate[];
  distanceMeters?: number;
  durationSeconds?: number;
}

@Component({
  selector: 'app-delivery-route-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="map-panel" aria-labelledby="route-map-title">
      <div class="map-heading">
        <div><span class="eyebrow">PERENCANAAN PENGIRIMAN</span><h2 id="route-map-title">Peta dan urutan rute</h2>
          <p>Pilih titik di peta, lalu hitung rute jalan berdasarkan urutan yang Anda tentukan.</p></div>
        <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Laporkan masalah peta</a>
      </div>
      <div class="map-toolbar">
        <button type="button" [class.selected]="mode()==='origin'" (click)="choose('origin')">Pilih asal</button>
        <button type="button" [class.selected]="mode()==='stop'" (click)="choose('stop')">Tambah titik</button>
        <button type="button" [class.selected]="mode()==='destination'" (click)="choose('destination')">Pilih tujuan</button>
        <button type="button" [disabled]="routing()||!canCalculate()" (click)="calculateRoute()">{{routing()?'Menghitung…':'Hitung rute jalan'}}</button>
        <button type="button" class="muted" (click)="clearRoute()">Hapus titik</button>
      </div>
      <p class="map-message" role="status">{{message()}}</p>
      @if (error()) { <p class="map-error" role="alert">{{error()}}</p> }
      <div class="map-layout">
        <div #mapCanvas class="map-canvas" aria-label="Peta interaktif OpenStreetMap"></div>
        <aside class="waypoints">
          <h3>Titik perjalanan</h3>
          <p><b>Asal</b><span>{{coordinateLabel(origin())}}</span></p>
          @for (stop of stops(); track $index; let index = $index) {
            <p class="stop"><b>Titik {{index+1}}</b><span>{{coordinateLabel(stop)}}</span>
              <span class="stop-actions"><button type="button" [disabled]="index===0" (click)="moveStop(index,-1)" aria-label="Naikkan titik">↑</button><button type="button" [disabled]="index===stops().length-1" (click)="moveStop(index,1)" aria-label="Turunkan titik">↓</button><button type="button" (click)="removeStop(index)" aria-label="Hapus titik">×</button></span>
            </p>
          }
          <p><b>Tujuan</b><span>{{coordinateLabel(destination())}}</span></p>
          @if (result(); as route) {
            <div class="route-result"><b>{{(route.distance/1000).toFixed(1)}} km</b><span>Estimasi {{Math.ceil(route.duration/60)}} menit</span></div>
          }
        </aside>
      </div>
      <small class="attribution-note">Peta © OpenStreetMap contributors. Rute dihitung oleh OSRM berdasarkan titik jalan; waktu tempuh merupakan estimasi dan tidak memakai data lalu lintas langsung.</small>
    </section>
  `,
  styles: [`
    :host{display:block}.map-panel{background:#fff;border:1px solid #dfe6ef;border-radius:14px;padding:20px;margin:16px 0;color:#192437}.map-heading{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.eyebrow{font-size:10px;letter-spacing:.13em;font-weight:800;color:#315efb}.map-heading h2{font-size:19px;margin:5px 0}.map-heading p,.map-message{color:#68778d;font-size:12px;line-height:1.5;margin:5px 0 12px}.map-heading a{font-size:12px;color:#315efb}.map-toolbar{display:flex;flex-wrap:wrap;gap:8px}.map-toolbar button,.stop-actions button{border:0;border-radius:7px;padding:8px 11px;background:#315efb;color:white;font-weight:650;cursor:pointer}.map-toolbar button.selected{background:#162e8e;box-shadow:0 0 0 2px #aebdff}.map-toolbar button.muted{background:#edf1f7;color:#45536b}.map-toolbar button:disabled,.stop-actions button:disabled{opacity:.45;cursor:not-allowed}.map-layout{display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:14px}.map-canvas{min-height:410px;border-radius:10px;background:#e8edf3;z-index:0}.waypoints{border:1px solid #e7ebf1;border-radius:10px;padding:12px;max-height:410px;overflow:auto}.waypoints h3{font-size:14px;margin:2px 0 10px}.waypoints p{display:grid;grid-template-columns:60px 1fr;gap:4px;margin:0;padding:8px 0;border-bottom:1px solid #eef1f5;font-size:11px}.waypoints p span{overflow-wrap:anywhere;color:#65738a}.waypoints .stop{grid-template-columns:60px 1fr}.stop-actions{grid-column:1/-1;display:flex;gap:4px}.stop-actions button{padding:3px 8px}.route-result{margin-top:12px;padding:12px;border-radius:9px;background:#edf5ff;display:grid;gap:4px}.route-result b{font-size:19px;color:#2149c8}.route-result span{font-size:12px;color:#53647e}.attribution-note{display:block;margin-top:10px;color:#758198;font-size:10px}.map-error{color:#a83228;background:#fff0ed;border-radius:8px;padding:9px 12px;font-size:12px}@media(max-width:800px){.map-layout{grid-template-columns:1fr}.waypoints{max-height:220px}.map-canvas{min-height:360px}}@media(max-width:560px){.map-panel{padding:14px}.map-heading{display:block}.map-toolbar button{font-size:11px;padding:8px}.map-canvas{min-height:320px}}
  `],
})
export class DeliveryRouteMapComponent implements OnInit, OnDestroy {
  @ViewChild('mapCanvas', { static: true }) private readonly mapCanvas!: ElementRef<HTMLDivElement>;
  @Output() readonly routeUpdated = new EventEmitter<DeliveryRouteMapUpdate>();

  private readonly http = inject(HttpClient);
  private map: L.Map|null = null;
  private markerLayer: L.LayerGroup|null = null;
  private routeLayer: L.LayerGroup|null = null;
  protected readonly origin = signal<Coordinate|null>(null);
  protected readonly destination = signal<Coordinate|null>(null);
  protected readonly stops = signal<Coordinate[]>([]);
  protected readonly mode = signal<'origin'|'stop'|'destination'|null>(null);
  protected readonly routing = signal(false);
  protected readonly message = signal('Peta berada pada tampilan Indonesia. Pilih tindakan di atas lalu klik peta.');
  protected readonly error = signal('');
  protected readonly result = signal<{distance:number;duration:number}|null>(null);
  protected readonly Math = Math;

  ngOnInit(): void { this.initializeMap(); }

  ngOnDestroy(): void {
    this.map?.remove();
    this.map = null;
  }

  protected choose(mode: 'origin'|'stop'|'destination'): void {
    this.mode.set(mode);
    this.message.set(mode==='origin'?'Klik peta untuk menentukan titik asal.':mode==='destination'?'Klik peta untuk menentukan titik tujuan.':'Klik peta untuk menambah titik pengiriman; urutannya dapat diubah.');
  }

  protected canCalculate(): boolean { return !!this.origin() && !!this.destination() && this.stops().length <= 20; }
  protected coordinateLabel(point: Coordinate|null): string { return point ? `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}` : 'Belum dipilih'; }

  protected moveStop(index: number, direction: -1|1): void {
    const items=[...this.stops()]; const target=index+direction;
    if(target<0||target>=items.length)return;
    [items[index],items[target]]=[items[target],items[index]]; this.stops.set(items); this.invalidateRoute(); this.renderPoints(); this.emitUpdate();
  }

  protected removeStop(index: number): void {
    this.stops.set(this.stops().filter((_,itemIndex)=>itemIndex!==index)); this.invalidateRoute(); this.renderPoints(); this.emitUpdate();
  }

  protected clearRoute(): void {
    this.origin.set(null); this.destination.set(null); this.stops.set([]); this.mode.set(null); this.invalidateRoute();
    this.message.set('Titik rute dihapus. Pilih asal, titik antara, dan tujuan pada peta.'); this.renderPoints(); this.emitUpdate();
  }

  protected async calculateRoute(): Promise<void> {
    const points=[this.origin(),...this.stops(),this.destination()].filter((point):point is Coordinate=>point!==null);
    if(points.length<2)return;
    this.routing.set(true);this.error.set('');this.message.set('Meminta rute jalan dari layanan OSRM…');
    try {
      const coordinates=points.map(({lat,lon})=>`${lon},${lat}`).join(';');
      const response=await firstValueFrom(this.http.get<OsrmRouteResponse>(`https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=true&alternatives=false`));
      if(response.code!=='Ok'||!response.routes?.length)throw new Error(response.message||'Rute jalan tidak ditemukan untuk titik yang dipilih.');
      const route=response.routes[0];
      this.result.set({distance:route.distance,duration:route.duration});
      this.routeLayer?.clearLayers();
      const geoJson={type:'Feature',properties:{},geometry:route.geometry};
      const line=L.geoJSON(geoJson as GeoJSON.Feature<GeoJSON.LineString>,{style:{color:'#315efb',weight:5,opacity:.88}}).addTo(this.routeLayer!);
      this.map?.fitBounds(line.getBounds(),{padding:[24,24],maxZoom:15});
      this.message.set('Rute berhasil dihitung mengikuti urutan titik yang dipilih.');
      this.emitUpdate(route.distance,route.duration);
    } catch(error) {
      this.error.set(error instanceof Error?error.message:'Layanan rute tidak dapat dihubungi. Periksa koneksi internet.');
      this.message.set('Rute belum berhasil dihitung. Titik yang dipilih tetap tersimpan pada formulir.');
    } finally { this.routing.set(false); }
  }

  private initializeMap(): void {
    try {
      if(!this.mapCanvas.nativeElement.isConnected)return;
      this.map=L.map(this.mapCanvas.nativeElement,{scrollWheelZoom:true}).setView([-2.5,118],5);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(this.map);
      this.markerLayer=L.layerGroup().addTo(this.map);
      this.routeLayer=L.layerGroup().addTo(this.map);
      this.map.on('click',(event:L.LeafletMouseEvent)=>this.addMapPoint({lat:event.latlng.lat,lon:event.latlng.lng}));
      setTimeout(()=>this.map?.invalidateSize(),0);
    } catch {
      this.error.set('Pustaka peta gagal dimuat. Formulir koordinat tetap dapat diisi manual.');
    }
  }

  private addMapPoint(point: Coordinate): void {
    const selected=this.mode();
    if(!selected){this.message.set('Pilih tombol asal, titik, atau tujuan sebelum mengeklik peta.');return;}
    const rounded={lat:Number(point.lat.toFixed(6)),lon:Number(point.lon.toFixed(6))};
    if(selected==='origin')this.origin.set(rounded);
    else if(selected==='destination')this.destination.set(rounded);
    else if(this.stops().length<20)this.stops.set([...this.stops(),rounded]);
    else {this.error.set('Maksimal 20 titik antara untuk satu permintaan rute.');return;}
    this.mode.set(null);this.error.set('');this.invalidateRoute();this.renderPoints();this.emitUpdate();
    this.message.set('Titik tersimpan. Tambahkan titik lain atau hitung rute jalan.');
  }

  private renderPoints(): void {
    if(!this.map||!this.markerLayer)return;
    this.markerLayer.clearLayers();
    const add=(point:Coordinate|null,label:string,kind:string)=>{if(!point)return;const icon=L.divIcon({className:'route-point-icon',html:`<span class="route-pin ${kind}">${label}</span>`,iconSize:[30,30],iconAnchor:[15,15]});L.marker([point.lat,point.lon],{icon}).bindPopup(`${label}: ${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`).addTo(this.markerLayer!);};
    add(this.origin(),'A','origin');this.stops().forEach((point,index)=>add(point,String(index+1),'stop'));add(this.destination(),'T','destination');
  }

  private invalidateRoute(): void {this.result.set(null);this.routeLayer?.clearLayers();}
  private emitUpdate(distanceMeters?:number,durationSeconds?:number): void {this.routeUpdated.emit({origin:this.origin(),destination:this.destination(),stops:this.stops(),distanceMeters,durationSeconds});}
}
