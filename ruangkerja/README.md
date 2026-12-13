# Ruangkerja

Aplikasi manajemen karyawan berbahasa Indonesia dengan Node.js 24. Admin dapat menambah, mengubah, mencari, dan menghapus profil, melihat anggota per departemen, serta mengekspor hasil filter ke CSV. Email kerja bersifat unik. Aplikasi menolak pembaruan apabila versi profil berubah sejak formulir dibuka.

## Jalankan di komputer

Dari folder utama repositori, jalankan:

```sh
npm ci
npm start
```

Buka http://127.0.0.1:3000. Mode demo lokal menyediakan 12 profil fiktif dan menyimpan perubahan di `data/ruangkerja.db` (SQLite). Server demo hanya menerima koneksi loopback. Untuk menjalankan pengujian, gunakan `npm test`.

## Deploy dari GitHub ke Skalo

1. Di akun Skalo Anda, siapkan proyek aplikasi dan database PostgreSQL yang dapat diakses oleh aplikasi. Salin URL koneksi lengkap sesuai konfigurasi TLS penyedia.
2. Hubungkan repositori GitHub `SukmadiArdi/Workshop` dan pilih cabang `main`. Untuk Railpack, gunakan akar repositori (`.`) sebagai direktori aplikasi.
3. Railpack mendeteksi Node.js 24 dari `package.json` di akar, memasang dependensi workspace, lalu menjalankan `npm start`. Biarkan perintah build pada pengaturan otomatis. Jika menggunakan Dockerfile, gunakan folder `ruangkerja` sebagai konteks build Docker.
4. Atur variabel di pengaturan aplikasi sebelum deploy.

| Variabel | Nilai |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | URL PostgreSQL dari penyedia. Akun database harus dapat membuat tabel dan mengelola baris. |
| `ADMIN_PASSWORD` | Kata sandi admin unik minimal 12 karakter. Simpan sebagai secret. |
| `PORT` | Gunakan port yang disediakan platform. Nilai bawaan aplikasi adalah `3000`. |

5. Jalankan satu instance aplikasi dan aktifkan akses HTTPS. Sesi admin disimpan di memori selama maksimal delapan jam dan berakhir saat aplikasi dimulai ulang. Profil karyawan disimpan di PostgreSQL. Tabel dibuat otomatis pada startup.
6. Setelah deployment berhasil, buka `/health` di domain aplikasi. Respons yang diharapkan adalah `{"ok":true}`. Di halaman login, pengunjung dapat menyalin kata sandi demo untuk mencoba 12 profil contoh. Perubahan demo disimpan di memori tab dan hilang saat keluar atau memuat ulang halaman. Gunakan `ADMIN_PASSWORD` untuk mengelola direktori di PostgreSQL.

Dashboard Skalo tersedia di https://app.skalo.id/. Nama menu dan opsi build dapat berbeda menurut workspace. Database lokal, kata sandi, dan URL koneksi produksi tidak disertakan dalam repositori.
