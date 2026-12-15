# Kasir POS — Angular

Frontend kasir retail untuk backend Node.js + PostgreSQL pada `D:\Startup\copilot\nodejs-postgresql`.
Dibuat dengan Angular standalone, routing lazy-loaded, TypeScript, dan SCSS tanpa library UI tambahan.

## Struktur boilerplate

```text
src/
├── app/
│   ├── core/                  Auth, HTTP, dan adapter API
│   ├── features/
│   │   ├── auth/              UI login
│   │   ├── pos/               Domain, application port, dan UI Sales
│   │   └── admin/             Domain, application port, dan UI administrasi
│   ├── shared/                Model bersama, utilitas, UI dan navigasi
│   ├── app.config.ts          Provider aplikasi global
│   ├── app.routes.ts          Route feature dan lazy loading
│   └── app.ts                 Root component / router outlet
├── styles.scss                Design tokens dan style global
└── main.ts                    Bootstrap aplikasi
```

Arsitektur mengikuti alur UI/feature → kontrak repository (domain) → adapter HTTP (`core/data-access`). `app.config.ts` menjadi composition root yang menghubungkan port ke adapter. Domain tidak mengimpor Angular; halaman bergantung pada token repository, bukan `HttpClient` atau implementasi adapter. `shared/ui` menyediakan kontrol tombol, field/label, input native yang tervalidasi, pencarian, alert, badge, spinner, dan paginasi. Route menggunakan `loadComponent`; proteksi navigasi dilakukan melalui guard dan otorisasi API tetap menjadi sumber kebenaran.

Saat menambahkan domain baru, mulai dari `features/<domain>/pages/` dan `features/<domain>/data-access/`. Tambahkan `models/` di feature bila kontraknya hanya digunakan feature tersebut; pindahkan ke `shared/models/` hanya jika dipakai bersama.

## Fitur saat ini

- Login menggunakan endpoint backend dan menyimpan sesi di `sessionStorage`.
- Bearer access token ditambahkan otomatis; token diperbarui dengan refresh-token rotation setelah API mengembalikan `401`.
- Katalog produk dengan pencarian nama/SKU, filter kategori, foto, dan indikator stok.
- Keranjang belanja, ubah jumlah, diskon rupiah, pembayaran tunai/QRIS/EDC/transfer/kartu, dan hitung kembalian tunai.
- Admin melihat ringkasan penjualan harian yang dihitung backend dari transaksi berhasil.
- Admin mengelola produk, pengguna, dan role melalui menu terpisah.
- Admin mengelola data cabang di `/admin/branches`, menghubungkan gudang ke cabang, dan memilih cabang yang dapat diakses untuk tiap pengguna. Akses POS non-admin dibatasi backend sesuai penugasan cabang. Admin dapat mengatur izin approval stok pada menu Role; akses laporan tetap admin-only sampai laporan dibatasi per cabang.
- Sales untuk admin dan kasir menyediakan alur checkout/penjualan produk.
- Menu POS admin (`/admin/pos`) menyediakan analytics operasional, pengelolaan promosi, rekonsiliasi settlement CSV dan sinkronisasi transaksi Xendit, ringkasan shift, serta pemantauan antrean checkout offline.
- Kasir dapat mengajukan void transaksi selesai dengan alasan dari ringkasan checkout; admin lain meninjau dan memutuskan di `Void & Anomali`. Persetujuan membuat retur/refund penuh dan pengembalian stok. Menu ini juga menjelaskan sinyal refund, void, dan diskon ≥10% subtotal, serta menyimpan catatan review.
- Harga POS dapat dijadwalkan per produk, customer B2B, kanal, gudang, tanggal efektif, dan minimum kuantitas; server menghitung ulang harga serta menolak checkout di bawah kuantitas minimum.
- Checkout kasir mendukung shift kas, customer/loyalty, kupon, gift card dan store credit pelanggan (termasuk split tender), channel toko/online/telepon/marketplace, pickup/pengiriman, serta antrean transaksi IndexedDB yang dapat disinkronkan kembali. Store credit hanya untuk transaksi toko dan saldonya divalidasi backend. Pembayaran tetap berstatus menunggu sampai backend/payment flow mengonfirmasikannya.
- Toko online publik tersedia di `/shop`; pelanggan dapat mendaftar, melihat katalog, memilih pickup/pengiriman, membuat checkout online, membuka tautan invoice, dan melihat status pembayaran.
- Menu Notifikasi (`/notifications`) menampilkan inbox pribadi, jumlah belum dibaca, dan aksi tandai dibaca; saat ini menerima notifikasi pembayaran dan keputusan approval inventory.
- Portal `/shop/orders` menampilkan transaksi akun sendiri, status pembayaran, cetak struk, riwayat retur, saldo poin/tier dan ledger loyalty (termasuk poin kedaluwarsa), saldo dan riwayat store credit, serta jadwal pengingat pesanan mingguan/bulanan. Pelanggan dapat memasukkan kembali item dari transaksi lunas ke keranjang toko untuk checkout manual; item yang tidak aktif dilewati dan harga/stok divalidasi ulang server. Pengingat jadwal tidak membuat transaksi atau menarik pembayaran otomatis. Poin baru kedaluwarsa setelah 12 bulan; poin legacy yang sudah ada sebelum migrasi tidak kedaluwarsa. Retur pada portal bersifat riwayat baca-saja; permintaan dan keputusan retur tetap melalui operasional admin. Akun pelanggan tidak dapat membuka workspace kasir.
- Admin mengakses Accounting untuk dashboard, daftar akun, jurnal umum, pemetaan akun, tutup buku, dan laporan finansial; transaksi POS mengirim metode pembayaran untuk pemetaan kas/bank.
- HRIS menyediakan master karyawan, absensi mandiri tanpa GPS dan koreksi admin, jadwal shift, cuti/lembur dengan persetujuan, draft/final payroll dan slip gaji pribadi, aturan PPh 21/BPJS bertanggal efektif, review KPI, rekrutmen, onboarding/offboarding, metadata dokumen, pelatihan, laporan, antrean persetujuan, dan audit HR.
- Route `/admin/hris/:section` untuk admin dan `/my-hr/:section` untuk absensi, cuti/lembur, slip gaji, dan KPI karyawan. Akun login perlu ditautkan ke profil karyawan oleh admin agar self-service tersedia.
- Menu `Keamanan Akun` (`/account/security`) menyediakan enrollment TOTP, recovery codes sekali pakai, verifikasi MFA saat login, daftar sesi perangkat, dan pencabutan sesi lain. Enrollment membutuhkan `MFA_ENCRYPTION_KEY` pada backend; perubahan status MFA memaksa semua sesi lama login ulang.
- Payroll menggunakan kalkulasi PPh 21 annualisasi progresif dan rekonsiliasi Desember; bukan keluaran pelaporan pajak resmi. Petugas payroll wajib memverifikasi tarif/plafon yang aktif dan aturan perusahaan sebelum finalisasi. Transfer gaji dan pelaporan pajak eksternal tidak termasuk.
- Admin mengakses workflow inventory untuk purchase order, QC/karantina, landed cost, transfer antar-gudang berpersetujuan, retur supplier, cycle count, recall lot/serial, fulfillment, forecast, reservasi/backorder, bin/putaway, scorecard supplier, dan audit mutasi.
- Admin dapat menyimpan resep produksi berisi produk hasil, takaran dasar, dan bahan baku; saat membuat batch cukup memilih resep serta jumlah hasil, lalu kebutuhan bahan dihitung otomatis dan stok bahan dipotong backend.
- Route `/admin/inventory-scanner` mendukung lookup barcode/SKU dengan scanner keyboard-wedge dan menyusun stocktake draft; lookup yang pernah dimuat dan draft stocktake disimpan lokal per akun untuk koneksi buruk, lalu disinkronkan dengan idempotency key saat online. Penerimaan PO memiliki antrean lokal serupa dan dikunci selama menunggu sinkronisasi. Data scan cache dapat usang; server tetap memvalidasi ulang stock dan PO, sehingga tinjau antrean yang gagal sebelum mencoba ulang. Posting stocktake tetap mengikuti alur persetujuan.
- Halaman Produk dan daftar bin inventory dapat mencetak label barcode Code 128 dari barcode/SKU produk atau kode lokasi gudang; browser perlu mengizinkan pop-up cetak.
- Route `/admin/inventory-planning/:section` menyediakan forecast demand, draft PO dari item forecast terpilih, reservasi/backorder, bin/putaway, scorecard supplier, dan laporan audit. Forecast berbasis rata-rata penjualan selesai dan bersifat rekomendasi; draft PO perlu ditinjau sebelum dipesan. Reservasi dan backorder yang masih aktif kedaluwarsa otomatis sesuai konfigurasi backend; reservasi yang sudah masuk checkout mengikuti hasil pembayaran.
- Layout responsif untuk desktop, tablet, dan ponsel.

Route `/login` memuat fitur autentikasi secara lazy; route kasir (`/`) dilindungi guard dan mengalihkan akun pelanggan ke toko. Tambahkan fitur baru sebagai folder mandiri di `src/app/features/<nama-fitur>/`, daftarkan route lazy di `app.routes.ts`, dan hindari menaruh aturan bisnis dalam komponen halaman.

Menu Sales (`/`) berisi checkout untuk admin dan kasir. Route `/admin/products`, `/admin/users`, dan `/admin/roles` khusus admin dan dilindungi guard sisi frontend serta otorisasi server. Menu Produk mendukung tambah, ubah, dan nonaktifkan produk melalui API backend; gambar hanya JPEG/PNG hingga 5 MiB. Menu Pengguna membuat akun admin/kasir melalui `POST /api/v1/users`; password tidak ditampilkan kembali setelah pembuatan. Menu Role mengelola nama, status, dan izin meninjau/menyetujui approval stok.

Grid daftar admin mendukung pengurutan naik/turun melalui header kolom. Daftar dengan pagination backend diurutkan di server sehingga cakupannya meliputi seluruh data, sedangkan laporan dan daftar role diurutkan sebelum pagination lokal.

Checkout kasir menyediakan tunai, transfer bank, kartu, QRIS manual, dan EDC. Untuk QRIS/EDC, kasir wajib memverifikasi pembayaran berhasil, memasukkan nominal yang sama persis dengan total, dan tetap terhubung ke backend; transaksi tersebut dicatat sebagai pembayaran manual tanpa gateway. Tunai mendukung kembalian. Toko online tetap menggunakan invoice dan status pembayaran yang dikonfirmasi backend. Pemetaan jurnal QRIS/EDC dapat diatur terpisah di Accounting; perubahan schema untuk pembayaran tagihan memerlukan migrasi `042-pos-payment-methods.sql`.

Shift kasir merekonsiliasi uang tunai terhitung terhadap float awal, penjualan tunai berhasil, dan refund tunai. Promosi/kupon dan harga produk khusus divalidasi server. Default loyalty saat ini adalah Rp1 per poin, 1 poin per Rp10.000 transaksi yang berhasil, dengan tier 1.000/5.000/20.000 poin; konfirmasikan aturan tersebut sebagai kebijakan bisnis sebelum produksi. Menu POS admin menerima CSV settlement dengan kolom `reference,payment_method,amount` dan opsional `paid_at`, atau sinkronisasi Xendit maksimal 31 hari. Pencocokan Xendit menggunakan ID sale dan ID invoice, bukan kesamaan channel/metode. `SETTLED` berarti dana tercatat pada saldo Xendit, tidak memastikan payout ke bank; proses rekonsiliasi tidak mengubah status pembayaran POS.

Saat offline, checkout tersimpan di IndexedDB pada browser dan dapat disinkronkan dari menu antrean. Sinkronisasi memakai idempotency key dan kembali melalui pemeriksaan stok serta alur pembayaran normal. Antrean tidak menjamin stok tetap tersedia atau transaksi telah dibayar; tinjau status hasil sinkronisasi. Menu inventory fulfillment mendukung pengiriman dan pickup; pickup bertransisi sampai `ready` lalu `collected`, sedangkan delivery tetap mencatat kurir/resi manual. Fulfillment tidak mengurangi stok kembali karena stok sudah diproses saat checkout.

## Menjalankan lokal

Prasyarat: Node.js `22.22.3+`, npm, dan backend POS aktif di `http://localhost:3000`.

```powershell
npm install
npm start
```

Buka `http://localhost:4200`. Angular dev-server meneruskan `/api` dan `/uploads` ke backend lokal melalui [proxy.conf.json](./proxy.conf.json). Backend tetap harus mengizinkan origin `http://localhost:4200` pada `CORS_ORIGINS`; daftar contoh pada `.env.example` sudah menyertakannya.

Jika target proxy berubah, mulai ulang `npm start` agar konfigurasi terbaru digunakan.

Pastikan stack backend, database, Redis, dan Kafka sudah siap. Buat akun administrator melalui prosedur bootstrap backend, lalu masuk memakai akun tersebut atau akun kasir yang dibuat admin.

## Perintah

```powershell
npm test
npm run build
npm run build -- --configuration development
```

Build statis tersedia pada `dist/retail-pos/browser/`. Untuk deployment, layani file hasil build melalui web server/reverse proxy HTTPS, arahkan `/api` dan `/uploads` ke backend, dan jangan mengekspos database, Redis, Kafka, atau Kubernetes API.

## Catatan keamanan dan konfigurasi

- API menggunakan relative URL `/api/v1`; frontend tidak berisi kredensial provider atau secret backend.
- Token disimpan di `sessionStorage`, bukan cookie `HttpOnly`, karena backend saat ini mengembalikan token pada body login. Ini mengurangi persistensi lintas sesi browser, tetapi token tetap dapat diakses JavaScript; lindungi deployment dengan HTTPS, CSP ketat, dependency review, dan pencegahan XSS. Untuk hardening production, pertimbangkan BFF/cookie `HttpOnly` dan CSRF protection.
- Browser dapat menampilkan akses admin berdasarkan role dari response, tetapi otorisasi sesungguhnya tetap harus diberlakukan backend.
- Jangan gunakan kredensial development atau Xendit live tanpa konfigurasi dan verifikasi operator.
- Backend tidak diuji terhadap provider pembayaran live; UI ini juga belum diuji end-to-end terhadap layanan live.
