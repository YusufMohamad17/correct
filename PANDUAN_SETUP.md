# 🎓 KoreksiSoal Online — Panduan Setup Database

## File yang Ada di Paket Ini

```
koreksisoal-online/
├── index.html          ← Tidak berubah
├── css/style.css       ← Tidak berubah  
├── js/
│   ├── data.js         ← Data default (tidak berubah)
│   ├── api.js          ← ✨ BARU: Layer koneksi ke Google Spreadsheet
│   └── app.js          ← ✨ DIMODIFIKASI: Semua operasi DB pakai api.js
└── Code.gs             ← ✨ BARU: Kode backend Google Apps Script
```

---

## 🚀 Langkah Setup (±15 Menit)

### LANGKAH 1 — Buat Google Spreadsheet

1. Buka [sheets.google.com](https://sheets.google.com)
2. Klik **"+ Blank"** untuk buat spreadsheet baru
3. Beri nama, contoh: **"Database KoreksiSoal"**
4. Catat **Spreadsheet ID** dari URL:
   ```
   https://docs.google.com/spreadsheets/d/[INI_SPREADSHEET_ID]/edit
   ```

---

### LANGKAH 2 — Setup Google Apps Script

1. Di spreadsheet, klik **Extensions → Apps Script**
2. Hapus semua kode yang ada di editor
3. Salin seluruh isi file **`Code.gs`** dan tempel di editor
4. Di baris paling atas, ganti nilai `SPREADSHEET_ID`:
   ```javascript
   const SPREADSHEET_ID = 'GANTI_DENGAN_ID_SPREADSHEET_ANDA';
   //                       ↑ isi dengan ID dari langkah 1
   ```
5. Klik **Save** (ikon disket atau Ctrl+S)
6. Klik tombol **Run** → pilih function **`initSheets`**
   - Izinkan akses Google Account saat diminta
   - Cek spreadsheet: 5 tab baru harus muncul (teachers, students, exams, submissions, activities)

---

### LANGKAH 3 — Deploy sebagai Web App

1. Klik **Deploy → New Deployment**
2. Klik ikon ⚙️ di samping "Select type" → pilih **Web app**
3. Isi konfigurasi:
   - **Description**: KoreksiSoal API v1
   - **Execute as**: Me (your Google account)
   - **Who has access**: **Anyone** ← penting!
4. Klik **Deploy**
5. Salin **Web app URL** yang muncul (terlihat seperti):
   ```
   https://script.google.com/macros/s/AKfycby.../exec
   ```

---

### LANGKAH 4 — Hubungkan ke Frontend

1. Buka file **`js/api.js`**
2. Di baris paling atas, ganti nilai `GAS_URL`:
   ```javascript
   const GAS_URL = 'GANTI_DENGAN_URL_DEPLOYMENT_APPS_SCRIPT_ANDA';
   //               ↑ tempel URL dari langkah 3
   ```
3. Simpan file

---

### LANGKAH 5 — Upload ke Hosting (Netlify/GitHub Pages)

Upload semua file ke hosting pilihan Anda (lihat README_ONLINE.md).
Pastikan file `js/api.js` ikut terupload.

---

## 🔐 Sistem Login

Setelah setup, setiap guru perlu **mendaftar sekali** dengan:
- Nama lengkap
- NIP
- Nama sekolah  
- Password

Login berikutnya menggunakan NIP + Password.
**Data setiap guru terpisah** — guru A tidak bisa melihat data guru B.

---

## 🟡 Mode Offline (Fallback Otomatis)

Jika `GAS_URL` belum diisi atau koneksi gagal, aplikasi **otomatis beralih ke mode offline** menggunakan localStorage browser. Badge di header akan menampilkan status:

- 🟢 **Online** = data tersimpan di Google Spreadsheet
- 🟡 **Offline** = data tersimpan di browser lokal saja

---

## ⚠️ Perhatian Penting

| Hal | Keterangan |
|-----|------------|
| **Kecepatan** | Setiap simpan ~1-3 detik (wajar untuk Apps Script) |
| **Batas kuota** | 20.000 request/hari per akun Google (lebih dari cukup) |
| **Foto profil** | Foto custom (base64) tidak disimpan ke Spreadsheet karena terlalu besar. Gunakan avatar bawaan. |
| **Redeploy** | Setiap ubah `Code.gs`, buat **New Deployment** baru (bukan re-deploy lama), lalu update `GAS_URL` |
| **Keamanan** | Password di-hash (SHA256) sebelum disimpan. Cocok untuk internal sekolah. |

---

## 🆘 Troubleshooting

**Error "API tidak terjangkau"**
→ Pastikan "Who has access" di-set ke **Anyone** saat deploy

**Error "Sheet tidak ditemukan"**  
→ Jalankan ulang function `initSheets` di Apps Script

**Data tidak tersimpan**
→ Cek Console browser (F12) untuk error detail

**Setelah update Code.gs, perubahan tidak berlaku**
→ Harus buat **New Deployment** — deployment lama tidak bisa diupdate
