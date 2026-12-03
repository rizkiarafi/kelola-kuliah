# KelolaKuliah Admin MCP Server

MCP server lokal (Stdio) berbasis Python (`FastMCP`) yang memberikan akses penuh setara **Admin** aplikasi **KelolaKuliah** kepada AI Agent.

## Mode Koneksi

1. **API Mode (Direkomendasikan)** — aktif otomatis jika `KELOLA_KULIAH_API_URL` diisi (mis. `https://kelola-kuliah.vercel.app` atau `http://localhost:8000`).
   - Login otomatis sebagai Admin ke `POST /api/auth/login` menggunakan `ADMIN_USERNAME` dan `ADMIN_PASSWORD` dari `.env` (atau `env` pada `mcp_config.json`).
   - Token JWT di-cache dan diperbarui otomatis jika kedaluwarsa / menerima `401`.
   - Seluruh validasi backend, zona waktu WIB (`Asia/Jakarta`), PBKDF2 hashing akun PJ, dan manajemen file Supabase Storage berjalan persis seperti aksi Admin di web.
2. **Direct Mode (Fallback)** — aktif jika `KELOLA_KULIAH_API_URL` kosong.
   - Memanggil `api.index.DatabaseAdapter` secara langsung menggunakan kredensial `DATABASE_URL` atau `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (key `service_role` / `sb_secret_...`).

## Instalasi Dependensi

```bash
pip install -r mcp_server/requirements.txt
```

## Konfigurasi di Antigravity (`~/.gemini/config/mcp_config.json`)

```json
{
  "mcpServers": {
    "kelola-kuliah-admin": {
      "command": "C:\\Users\\USER\\AppData\\Local\\Programs\\Python\\Python311\\python.exe",
      "args": [
        "f:\\Dokumenku\\AI Roadmap\\kelola-kuliah\\mcp_server\\server.py"
      ],
      "env": {
        "KELOLA_KULIAH_API_URL": "https://kelola-kuliah.vercel.app"
      }
    }
  }
}
```

> Kredensial `ADMIN_USERNAME` dan `ADMIN_PASSWORD` dibaca otomatis dari file `.env` di root repositori sehingga password tidak perlu ditulis ulang di `mcp_config.json`.

## Daftar Tools Admin (23 Tools)

| Kategori | Tool | Deskripsi |
| --- | --- | --- |
| Status | `get_admin_status` | Verifikasi autentikasi admin, waktu server WIB, dan statistik KPI dashboard (termasuk total link GDrive) |
| Mata Kuliah | `list_courses` | Daftar mata kuliah beserta `gdrive_links` (opsional `include_stats=True` untuk jumlah tugas, PJ, & link GDrive) |
| Mata Kuliah | `get_course` | Detail 1 mata kuliah beserta `gdrive_links`, daftar tugas, dan akun PJ-nya |
| Mata Kuliah | `create_course` | Tambah mata kuliah baru (opsional `gdrive_links`) |
| Mata Kuliah | `update_course` | Edit nama/kode mata kuliah (parsial) |
| Mata Kuliah | `delete_course` | Hapus mata kuliah beserta tugas, link Google Drive, akun PJ, dan gambar terkait |
| Link GDrive | `list_gdrive_links` | Daftar seluruh link Google Drive pengumpulan tugas per mata kuliah (opsional filter `course_id`) |
| Link GDrive | `add_course_gdrive_link` | Tambahkan link Google Drive baru (judul + URL) pada mata kuliah |
| Link GDrive | `update_course_gdrive_link` | Edit judul dan/atau URL link Google Drive mata kuliah (parsial) |
| Link GDrive | `delete_course_gdrive_link` | Hapus link Google Drive tertentu dari mata kuliah |
| Jadwal | `get_schedule` | Ambil jadwal kuliah mingguan tersimpan (read-only; sinkronisasi BAAK khusus Superadmin) |
| Tugas | `list_tasks` | Daftar tugas dengan filter `course_id`, `week`, `status` (`active`/`expired`/`urgent`/`critical`), dan `search` |
| Tugas | `get_task` | Detail 1 tugas berdasarkan `task_id` |
| Tugas | `create_task` | Tambah tugas baru (WIB), mendukung `submit_via_gdrive`, `gdrive_link_id`, `local_image_paths`, & `image_urls` |
| Tugas | `update_task` | Edit tugas secara parsial (termasuk `submit_via_gdrive` & `gdrive_link_id`), tambah/hapus lampiran gambar |
| Tugas | `delete_task` | Hapus tugas beserta lampiran gambar di Storage |
| Akun PJ | `list_pj_accounts` | Daftar semua akun PJ Mata Kuliah (tanpa hash password) |
| Akun PJ | `get_pj_account` | Detail 1 akun PJ |
| Akun PJ | `create_pj_account` | Buat akun PJ baru untuk mata kuliah tertentu |
| Akun PJ | `update_pj_account` | Edit mata kuliah, username, nama lengkap, atau reset password akun PJ |
| Akun PJ | `delete_pj_account` | Hapus akun PJ |
| Media | `upload_task_images` | Unggah 1 atau lebih gambar (JPG/PNG/WEBP, maks 5 MB) dari file lokal atau base64 ke Supabase Storage |
| Media | `list_media` | Daftar seluruh gambar lampiran tugas (Galeri Media) |

## MCP Resources

- `kelola://summary` — Ringkasan dashboard & waktu WIB dalam JSON
- `kelola://courses` — Daftar mata kuliah beserta statistik
- `kelola://tasks/active` — Daftar tugas aktif diurutkan dari deadline terdekat
- `kelola://pj-accounts` — Daftar seluruh akun PJ Mata Kuliah
- `kelola://gdrive-links` — Daftar seluruh link Google Drive pengumpulan tugas per mata kuliah
