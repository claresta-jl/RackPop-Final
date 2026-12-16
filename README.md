# RackPop

RackPop adalah aplikasi web full-stack untuk manajemen konsinyasi dan sewa rak toko retail photocard/merchandise.

## Teknologi

- Node.js, Express 5, Microsoft SQL Server melalui `mssql`
- JWT + `bcryptjs`
- HTML5, CSS3, Vanilla JavaScript ES Modules
- Arsitektur: routes → controllers → services → repositories → database

## Instalasi

```powershell
npm install
Copy-Item .env.example .env
npm start
```

Konfigurasi `.env`:

```env
PORT=3000
DB_SERVER=localhost\SQLEXPRESS
DB_DATABASE=db_RackPop
DB_USER=
DB_PASSWORD=
DB_ENCRYPT=false
DB_TRUST_CERT=true
JWT_SECRET=ubah-dengan-rahasia-kuat
JWT_EXPIRES_IN=8h
```

Untuk autentikasi SQL Server Windows, kosongkan `DB_USER` dan `DB_PASSWORD`.

## Database

Objek tabel, view, fungsi, dan stored procedure `db_RackPop` harus sudah tersedia. Data demo dapat disiapkan langsung dari aplikasi dengan:

```powershell
node seed-demo.js
```

Script tersebut mengisi akun, kategori rak, grup, kontrak sewa, dan barang contoh secara idempoten. Tidak perlu membuka SSMS untuk mengisi data demo.

Akun seed:

| Peran | Email | Password |
|---|---|---|
| Admin | admin@rackpop.com | 123456 |
| Kasir | kasir@rackpop.com | 123456 |
| Tenant (Arin Store) | arin@gmail.com | 123456 |

Backend wajib memanggil objek database existing:

- Views: katalog POS, unpaid sales, rental aktif/hampir habis, slow moving, dan rak kosong.
- Scalar functions: komisi toko dan saldo tenant belum diklaim.
- Stored procedures: checkout POS, payout, persetujuan/retur barang.
- Trigger: perubahan status barang/saldo saat penjualan dan pencairan.

Pembatalan kontrak aktif memindahkan barang `Active`/`Pending` ke status `Returned` agar kompatibel dengan constraint status `tbItems` yang tersedia; skema database tidak perlu diubah.

Untuk database baru yang telah memiliki objek tersebut, [database/seed.sql](database/seed.sql) tetap tersedia sebagai DML seed legacy.

## Menjalankan

```powershell
npm start
```

Buka `http://localhost:3000`.

## Pemetaan Fitur

- F1/F15: autentikasi, registrasi tenant, dan profil.
- F2: dashboard Admin, Kasir, dan Tenant.
- F3/F4: pengguna, rak, dan grup.
- F5: sewa/monitoring rak dan pembatalan kontrak aktif oleh Admin atau Tenant.
- F6-F8: barang titipan, approval, dan pengembalian.
- F9-F10: POS dengan validasi uang tunai/kembalian dan riwayat struk thermal 80 mm.
- F11-F12: dompet, payout, approval pencairan.
- F13-F14: laporan Tenant dan toko dengan filter tanggal dan pencarian; laporan toko juga dapat difilter per Tenant.

## Konsistensi

Tabel dan logika di layer database tidak dibuat ulang oleh Node.js. Repository memisahkan query DAL; service memvalidasi aturan API; controller menangani HTTP; middleware membatasi RBAC; dan frontend memisahkan modul per peran.
