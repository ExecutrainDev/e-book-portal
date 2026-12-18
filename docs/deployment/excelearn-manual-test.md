# Panduan Uji Manual & Pemahaman Alur — Excelearn Pitch Instance

> Dokumen untuk QA/manual testing instance **Excelearn** (pitch demo).
> Server: `43.157.243.172` (Dokploy) · Database: PostgreSQL `mis_db` (3 schema) · Storage: MinIO (S3) · Auth: Keycloak realm `mis-student-portal`.

---

## 1. Akses & Akun Demo

| Komponen | URL | Keterangan |
|---|---|---|
| Aplikasi Internal (MIS) | https://internal.excelearn.co.id | Untuk role admin, sales, finance, trainer, management |
| Student Portal | https://student-portal.excelearn.co.id | Untuk role student & pic |
| API Gateway | https://api.excelearn.co.id | Semua API lewat sini (health: `/health`) |
| Keycloak (Auth) | https://auth.excelearn.co.id | Halaman login SSO; Admin Console: `/admin` |
| Verifikasi Sertifikat | https://internal.excelearn.co.id/preview-certificate-verification | Halaman publik untuk QR code sertifikat |

### Akun demo (sudah dibuat & teruji)

| Email | Password | Role | Aplikasi |
|---|---|---|---|
| `admin@excelearn.co.id` | `Excelearn#Admin25` | admin | Internal (MIS) |
| `student@excelearn.co.id` | `Excelearn#Student25` | student | Student Portal |
| `trainer@excelearn.co.id` | `Excelearn#Trainer25` | trainer | Internal (MIS) |

> Keycloak Admin Console: buka https://auth.excelearn.co.id/admin, login `admin` / `145c2502cd4e2de6b00dbac1fabbdcafaff2bdc8d92849ae` (realm `master`). Untuk membuat user baru: **Realm mis-student-portal → Users → Add user** (isi email, set password di tab Credentials — non-temporary), lalu **Role mappings → Assign role → realm role** sesuai tabel role di bawah.

---

## 2. Arsitektur Singkat (untuk pemahaman)

```
Browser ──► Traefik (Dokploy)
             ├─ internal.excelearn.co.id  ─► frontend (MIS, Next.js)
             ├─ student-portal.…          ─► student-frontend (Next.js)
             ├─ api.…                     ─► api-gateway (Express)
             │                               ├─ /api/v1/internal/*  ─► internal-api  ──┐
             │                               ├─ /api/v1/external/*  ─► student-api   ──┤
             │                               └─ /realms, /admin …  ─► keycloak        │
             └─ auth.…                     ─► (ke api-gateway juga)                   │
                                                                    PostgreSQL mis_db ◄┘
                                                                    (schema: student, internal, keycloak)
                                                                    MinIO https://s3.notu.dev
```

- **Satu database, tiga schema**: `student` (data portal siswa), `internal` (data MIS: account, training, certificate, dll.), `keycloak` (data auth realm).
- **Keycloak** = sumber kebenaran user & role. Login semua aplikasi lewat OIDC (PKCE). Token diverifikasi ulang oleh gateway **setiap request** (role dibaca ulang dari Keycloak — role yang dicabut langsung efektif).
- **Storage file** (materi, sertifikat, gambar, video) tersimpan di **MinIO** bucket `image` / `video` / `documents` — kompatibel penuh dengan Azure Blob lama (mode aktif otomatis: S3).
- **API Gateway** mengautentikasi token, lalu meneruskan request ke backend API dengan header terpercaya. Frontend **tidak pernah** bicara langsung ke internal-api/student-api.

---

## 3. Konsep Kunci Sebelum Menguji

1. **Role & Active Role.** Satu user boleh punya beberapa role (mis. `student` + `pic`). Saat login, aplikasi memilih satu *active role* — di UI ada **role switcher** (dropdown role di header). Semua menu & API call mengikuti active role. Ganti role = ganti "topi" — menu berubah.
2. **7 role bisnis**:
   - **External (Student Portal):** `student` (siswa), `pic` (Person In Charge — kontak perusahaan, lihat laporan & akun training perusahaannya).
   - **Internal (MIS):** `admin` (superuser internal), `sales` (penawaran & registrasi), `finance` (invoice), `trainer` (pengajar), `management` (eksekutif/laporan).
3. **Provisioning otomatis:** login pertama seorang `student` otomatis membuat profil siswa di DB (tidak perlu dibuatkan dulu di backend).
4. **Setiap request API membawa header `x-active-role`** (dikirim frontend otomatis). Jika Anda menguji API manual (curl/Postman) lewat `https://api.excelearn.co.id`, sertakan header ini + Bearer token.

---

## 4. Skenario Uji — Student Portal

Login: buka https://student-portal.excelearn.co.id → tombol login → form Keycloak → login `student@excelearn.co.id`.

| # | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| S1 | Login pertama | Login dengan akun student | Berhasil masuk dashboard; profil siswa otomatis terbentuk (cek: menu My Profile terisi email/nama) |
| S2 | Dashboard | Lihat student-dashboard | Ringkasan training, status, pengumuman tampil tanpa error |
| S3 | Learning Path | Buka menu Learning Path | Daftar modul/materi kelas aktif (jika belum di-enroll kelas, tampil kosong — normal) |
| S4 | E-Courseware | Buka e-courseware | Daftar materi digital (PDF/buku) — klik membuka dokumen dari MinIO (presigned URL) |
| S5 | Pre/Post Test | Buka pre-post-test | Soal ujian tersedia jika kelas sudah dikonfigurasi |
| S6 | Attendance | Buka attendance | Riwayat/jadwal kehadiran kelas |
| S7 | Evaluation Form | Buka evaluation-form | Form penilaian kelas/trainer (aktif setelah kelas berjalan/selesai) |
| S8 | Remote Lab | Buka remote-lab | Akses lab remote (jika dikonfigurasi untuk kelas) |
| S9 | Skill Matrix & Course History | Buka keduanya | Riwayat kelas & matriks skill |
| S10 | Logout | Klik logout | Kembali ke halaman login; token dicabut |

**Catatan data demo:** siswa baru **belum ter-enroll kelas apa pun** — mayoritas menu tampil kosong sampai admin membuat training + meng-enroll siswa (lihat skenario I5). Untuk demo cepat, buat 1 training di aplikasi internal lalu enroll siswa demo.

## 5. Skenario Uji — PIC (Student Portal dengan role pic)

1. Buat user baru dengan role `pic` (via Keycloak Admin Console, lihat §1) atau assign role pic ke user existing.
2. Login di Student Portal → pilih active role **pic**.
3. Buka **pic-dashboard** → ringkasan akun perusahaan.
4. Buka **training-account** → daftar training milik perusahaan.
5. Buka **training-report** → laporan hasil training karyawan perusahaan.

## 6. Skenario Uji — Aplikasi Internal (MIS)

Login: https://internal.excelearn.co.id → login `admin@excelearn.co.id` (atau role lain).

### Admin (hampir semua modul)

| # | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| I1 | Dashboard | Login admin | Dashboard admin tampil, angka ringkasan ter-load |
| I2 | Industry | Menu Industry (Sales→Industry) | 16 industri master tampil (seeder) — termasuk "Personal" (tidak bisa dinonaktifkan) |
| I3 | Account | Sales→Accounts | Daftar akun; minimal ada akun "Personal" (ACC-000001) yang terkunci (tidak bisa dihapus/rename) |
| I4 | Student management | Admin→Students | CRUD siswa; **buat 1 siswa baru** → tersimpan, muncul di daftar |
| I5 | Training + enrollment | Admin→Trainings → buat training (pilih course, trainer, room, jadwal) → enroll siswa demo | Training terbuat; siswa muncul di peserta; siswa tsb sekarang melihat kelasnya di Student Portal (S3) |
| I6 | Generate Certificate | Admin→Generate-Certificate (atau Certification) | Sertifikat terbit untuk siswa yang lulus; PDF tersimpan ke MinIO; siswa melihat sertifikatnya di portal |
| I7 | Verifikasi QR | Scan/visit URL QR pada sertifikat | Halaman publik verifikasi menampilkan data sertifikat valid |
| I8 | System monitoring | Admin→System-Monitoring | Status semua service (gateway, internal, student, keycloak) hijau/UP |
| I9 | Access logs & Audit trail | Admin→Access-Logs, Audit-Trail | Log aktivitas & event Keycloak terisi (audit collector aktif) |
| I10 | Rooms, Trainers, Courses, Categories | CRUD masing-masing | Semua operasi CRUD berfungsi |

### Sales

| # | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| L1 | Registration Form | Sales→Registration-Form → isi form registrasi klien baru | Form tersimpan, masuk antrian review |
| L2 | Review request | (role admin) Request-Forms → review & approve | Akun perusahaan + PIC otomatis dibuat; status berubah |
| L3 | Quotation | Sales→Quotation → buat penawaran (item, harga) | Quotation tersimpan; PDF preview muncul |
| L4 | Kirim quotation via email | Tombol kirim email | ⚠️ Butuh SMTP — lihat §8 (batasan) |
| L5 | Monitoring class | Sales→Monitoring-Class | Daftar kelas berjalan hari ini |

### Trainer

| # | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| T1 | Login trainer | Login `trainer@excelearn.co.id`, active role trainer | Hanya menu trainer: My Class List, Calendar, Monitor Class, Finished Class, Book Reader |
| T2 | My Class List | Buka | Kelas yang diajar trainer (kosong jika belum di-assign — assign lewat I5 sebagai admin) |
| T3 | Monitor class | Buka Monitor-Class | Presensi & progres siswa kelas aktif |
| T4 | Recap kelas | Di kelas selesai: unduh recap PDF | PDF recap ter-download |

### Finance

| # | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| F1 | Invoice | Login role finance → Finance→Invoice-List | Daftar invoice training; filter/status bekerja |

---

## 7. Alur Bisnis End-to-End (naratif)

1. **Registrasi klien** — PIC perusahaan mengisi *Registration Form* (atau sales memasukkan). Sales/admin mereview; saat disetujui sistem membuat: **Industry→Account perusahaan→PIC (Keycloak user, role pic)**.
2. **Aktivasi PIC** — PIC menerima email aktivasi → set password → bisa login Student Portal dengan role pic. *(Pitch tanpa SMTP: buat PIC langsung di Keycloak Admin Console — lihat §8.)*
3. **Persiapan kelas (internal)** — admin menyiapkan *Course, Trainer, Room, Training Material* lalu membuat **Training** (kelas) dengan jadwal & ruangan, lalu **enroll siswa** (bisa dari akun perusahaan, atau siswa "Personal" individu).
4. **Siswa belajar (student portal)** — siswa login, melihat *Learning Path*, membaca *E-Courseware* (dokumen dari MinIO), mengerjakan *Pre/Post Test*, check-in *Attendance*, memakai *Remote Lab*, mengisi *Evaluation Form* di akhir kelas.
5. **Monitoring (trainer/sales)** — trainer mencatat kehadiran & penilaian; sales memantau via Monitoring Class.
6. **Sertifikat** — setelah kelas selesai & siswa lulus, admin **menerbitkan sertifikat** (PDF dibuat & disimpan di MinIO, tercatat di DB). Siswa mengunduhnya di portal; QR code-nya bisa diverifikasi publik (halaman verifikasi).
7. **Tagihan** — finance melihat *invoice* per training dan memproses pembayaran.
8. **Penawaran (paralel)** — alur quotation: sales membuat penawaran → (kirim via email bila SMTP aktif) → klien setuju → lanjut ke registrasi.

---

## 8. Batasan & Catatan Instance Pitch Ini

1. **SMTP belum dikonfigurasi** → fitur yang **gagal/skip** saat ini: kirim email aktivasi PIC (503 "not configured" — tapi PIC tetap bisa dibuat manual via Keycloak Admin Console), kirim quotation via email, notifikasi email lain (form registrasi hanya tercatat, tidak dikirim). Untuk mengaktifkan: isi `MAIL_HOST/MAIL_PORT/MAIL_USERNAME/MAIL_PASSWORD/MAIL_FROM_ADDRESS` di environment Dokploy lalu redeploy.
2. **Stack MIS lama di server yang sama sudah dihentikan** (`management-information-system-mis-stack-*-student-api-1` & `-student-frontend-1`; **database lama tetap hidup**). Jangan di-start ulang selama pitch berjalan — setelah deploy compose hardening (alias DNS `mis-single-*`), start ulang stack lama sudah aman.
3. **Sertifikat TLS Let's Encrypt** — request pertama ke tiap subdomain memicu penerbitan (sempat lambat beberapa detik). Keempat subdomain sudah terbit & valid.
4. **Rotasi kredensial sebelum dipakai serius** (semua nilai ada di `.env.server-single` lokal / Dokploy env): password superuser DB, password role DB, admin Keycloak, secret semua client, GATEWAY/SERVICE_SHARED_SECRET, kredensial MinIO. Saat rotasi: ganti di Keycloak Admin Console / Admin API + environment Dokploy + (untuk DB) `ALTER ROLE`.
5. **Perbaiki 2 baris di Dokploy Environment tab** (koreksi secret yang salah salin — wajib agar deploy berikutnya tidak regres): ganti `KEYCLOAK_AUDIT_CLIENT_SECRET` dan `KEYCLOAK_PROVISIONER_CLIENT_SECRET` dengan nilai lengkap 86 karakter (ada di `.env.server-single` lokal yang sudah diperbaiki — baris `KEYCLOAK_AUDIT_CLIENT_SECRET=…` dan `KEYCLOAK_PROVISIONER_CLIENT_SECRET=…`).
6. **File & kredensial demo** akun demo dibuat via Keycloak Admin API — password bisa diganti kapan saja dari Admin Console.

## 9. Operasional Cepat (cheat sheet)

```bash
# SSH (kunci sudah terpasang untuk sesi ini)
ssh -i ~/.ssh/mis_pitch_key ubuntu@43.157.243.172

# Status container
docker ps --filter name=ebook-portal-instance

# Log service
docker logs ebook-portal-instance-oiuffp-internal-api-1 --tail 50
docker logs ebook-portal-instance-oiuffp-api-gateway-1 --tail 50

# Health endpoint
curl -s https://api.excelearn.co.id/health

# Keycloak: tes klien audit (harus 200)
curl -s -o /dev/null -w '%{http_code}' -d 'grant_type=client_credentials&client_id=mis-audit-reader&client_secret=<secret>' \
  https://auth.excelearn.co.id/realms/mis-student-portal/protocol/openid-connect/token

# DB (dari mana saja — DB terekspos 5434)
psql "postgresql://mis_internal:<pw>@43.157.243.172:5434/mis_db" -c '\dt internal.*'

# Redeploy setelah perubahan kode (git push dulu)
# → Dokploy UI: resource compose → Deploy (bangun ulang image)
# → atau via server: cd /etc/dokploy/compose/ebook-portal-instance-oiuffp/code
#    && docker compose -f docker-compose.single.yml up -d --build

# Migrasi ulang (aman, idempoten)
cd /etc/dokploy/compose/ebook-portal-instance-oiuffp/code
export COMPOSE_PROJECT_NAME=ebook-portal-instance-oiuffp
docker compose -f docker-compose.single.yml --profile migration run --rm migrate-internal
```

## 10. Baseline Otomatis (sudah diverifikasi sebelum dokumen ini)

- ✅ Keempat subdomain HTTPS + sertifikat valid; semua frontend/API merespons 200.
- ✅ OIDC discovery, login PKCE penuh (browser-equivalent) sukses untuk student & admin.
- ✅ `GET /api/v1/external/me` (student) → 200, profil siswa otomatis terbentuk di DB.
- ✅ `GET /api/v1/internal/industries` (admin) → 200 + 16 industri master.
- ✅ Audit collector Keycloak berjalan (0 error setelah perbaikan secret).
- ✅ Schema DB: `student` ✓, `internal` ✓ (95 migration + seeder + akun "Personal" ACC-000001), `keycloak` ✓ (realm + 5 client + password-verifier).
- ✅ MinIO/S3 aktif di internal-api (bucket auto-create; presigned URL; upload/download pernah diverifikasi end-to-end).
- ✅ Bug DNS lintas-stack (gateway kena arahkan ke container stack lama) sudah diperbaiki permanen via alias `mis-single-*` (aktif setelah deploy berikutnya).
- ✅ system-monitor: entrypoint mandiri diperbaiki (aktif setelah deploy berikutnya).
