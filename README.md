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
- Keranjang belanja, ubah jumlah, diskon rupiah, input pembayaran tunai, dan hitung kembalian.
- Admin melihat ringkasan penjualan harian yang dihitung backend dari transaksi berhasil.
- Admin mengelola produk, pengguna, dan role melalui menu terpisah.
- Sales untuk admin dan kasir menyediakan alur checkout/penjualan produk.
- Menu POS admin (`/admin/pos`) menyediakan analytics operasional, pengelolaan promosi, rekonsiliasi settlement CSV dan sinkronisasi transaksi Xendit, ringkasan shift, serta pemantauan antrean checkout offline.
- Checkout kasir mendukung shift kas, customer/loyalty, kupon, channel toko/online/telepon/marketplace, pickup/pengiriman, serta antrean transaksi IndexedDB yang dapat disinkronkan kembali. Pembayaran tetap berstatus menunggu sampai backend/payment flow mengonfirmasikannya.
- Salesman dapat membuat penjualan dengan memilih customer yang ditugaskan; Customer hanya dapat melihat katalog Sales sesuai izin API.
- Admin mengakses Accounting untuk dashboard, daftar akun, jurnal umum, pemetaan akun, tutup buku, dan laporan finansial; transaksi POS mengirim metode pembayaran untuk pemetaan kas/bank.
- HRIS menyediakan master karyawan, absensi mandiri tanpa GPS dan koreksi admin, jadwal shift, cuti/lembur dengan persetujuan, draft/final payroll dan slip gaji pribadi, aturan PPh 21/BPJS bertanggal efektif, review KPI, rekrutmen, onboarding/offboarding, metadata dokumen, pelatihan, laporan, antrean persetujuan, dan audit HR.
- Route `/admin/hris/:section` untuk admin dan `/my-hr/:section` untuk absensi, cuti/lembur, slip gaji, dan KPI karyawan. Akun login perlu ditautkan ke profil karyawan oleh admin agar self-service tersedia.
- Menu `Keamanan Akun` (`/account/security`) menyediakan enrollment TOTP, recovery codes sekali pakai, verifikasi MFA saat login, daftar sesi perangkat, dan pencabutan sesi lain. Enrollment membutuhkan `MFA_ENCRYPTION_KEY` pada backend; perubahan status MFA memaksa semua sesi lama login ulang.
- Payroll menggunakan kalkulasi PPh 21 annualisasi progresif dan rekonsiliasi Desember; bukan keluaran pelaporan pajak resmi. Petugas payroll wajib memverifikasi tarif/plafon yang aktif dan aturan perusahaan sebelum finalisasi. Transfer gaji dan pelaporan pajak eksternal tidak termasuk.
- Admin mengakses workflow inventory untuk purchase order, QC/karantina, landed cost, transfer antar-gudang berpersetujuan, retur supplier, cycle count, recall lot/serial, fulfillment, forecast, reservasi/backorder, bin/putaway, scorecard supplier, dan audit mutasi.
- Route `/admin/inventory-scanner` mendukung lookup barcode/SKU dengan scanner keyboard-wedge dan menyusun stocktake draft; posting tetap mengikuti alur persetujuan stocktake.
- Route `/admin/inventory-planning/:section` menyediakan forecast demand, reservasi/backorder, bin/putaway, scorecard supplier, dan laporan audit. Forecast berbasis rata-rata penjualan selesai dan bersifat rekomendasi. Reservasi POS dapat dipilih saat checkout, tidak kedaluwarsa otomatis, dan akan dipenuhi atau dipulihkan sesuai hasil pembayaran.
- Layout responsif untuk desktop, tablet, dan ponsel.

Route `/login` memuat fitur autentikasi secara lazy; route kasir (`/`) dilindungi auth guard. Tambahkan fitur baru sebagai folder mandiri di `src/app/features/<nama-fitur>/`, daftarkan route lazy di `app.routes.ts`, dan hindari menaruh aturan bisnis dalam komponen halaman.

Menu Sales (`/`) berisi checkout untuk admin dan kasir. Route `/admin/products`, `/admin/users`, dan `/admin/roles` khusus admin dan dilindungi guard sisi frontend serta otorisasi server. Menu Produk mendukung tambah, ubah, dan nonaktifkan produk melalui API backend; gambar hanya JPEG/PNG hingga 5 MiB. Menu Pengguna membuat akun admin/kasir melalui `POST /api/v1/users`; password tidak ditampilkan kembali setelah pembuatan. Menu Role mengelola nama role bawaan.

Grid daftar admin mendukung pengurutan naik/turun melalui header kolom. Daftar dengan pagination backend diurutkan di server sehingga cakupannya meliputi seluruh data, sedangkan laporan dan daftar role diurutkan sebelum pagination lokal.

Checkout menyediakan pilihan tunai, transfer bank, dan kartu untuk pemetaan akun. Jurnal penjualan diposting setelah pembayaran berhasil; pembelian bahan baku membuat jurnal persediaan/utang. Menu Accounting menyajikan laporan dari ledger dan laporan nilai persediaan. Aset tetap dan penyusutan terjadwal belum otomatis; saldo awal dan beban dapat dicatat melalui jurnal umum. Halaman checkout Xendit dan chat belum tersedia; halaman rekonsiliasi admin dapat mengambil transaksi Xendit dan mencocokkannya ke POS tanpa mengubah status pembayaran. Backend saat ini belum menyediakan endpoint daftar semua pengguna, sehingga form menampilkan akun yang dibuat hanya selama sesi halaman ini; API manajemen pengguna lengkap perlu endpoint list/status. Harga dan stok transaksi tetap dihitung ulang oleh backend.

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
