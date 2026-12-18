# Panduan Redeployment MIS-StudentPortal untuk Excelearn

Dokumen ini menjadi acuan men-deploy-ulang monorepo **MIS-StudentPortal** (milik
ExecuTrain) di server milik anak perusahaan **Excelearn**. Diasumsikan Anda hanya
menerima repo ini (tanpa akses infrastruktur ExecuTrain), sehingga seluruh
kebutuhan eksternal (storage, SMTP, domain, credential) harus dibuat baru.

> Status repo: dikerjakan dari branch `development`. Jangan push ke remote
> ExecuTrain. Remote baru untuk Excelearn akan disiapkan terpisah.
>
> Mode hemat resource untuk pitching (satu server, satu database eksternal,
> tiga schema) dibahas terpisah di
> [`single-server-pitch.md`](./single-server-pitch.md).

---

## 1. Ringkasan arsitektur (apa yang dijalankan repo ini)

Monorepo npm workspaces + Turborepo dengan komponen:

| Komponen | Path | Fungsi |
| --- | --- | --- |
| Frontend internal (MIS) | `app/fe` | Next.js 15 untuk trainer, sales, admin, finance, management |
| Frontend student | `app/student-fe` | Next.js 15 untuk student dan PIC |
| API Gateway | `gateway` | Express: validasi JWT Keycloak, rate limit, proxy ke backend |
| Student API | `app/be/student-api` | Express + Sequelize; database student (attendance, elearning, certificate, remote lab, PIC) |
| Internal API | `app/be/internal-api` | Express + Sequelize; database internal (quotation, invoice, request form, sertifikat, dsb. + system monitor) |
| Keycloak (custom image) | `keycloak/` | Keycloak 26.7.3 + custom provider (reset password) + login theme + realm `mis-student-portal` |
| Packages | `packages/*` | shared-types, config, logger, auth, api-client, ui |

Alur request: `Browser → Frontend → api.<domain> (gateway) → Backend API → PostgreSQL`
dan `Browser → auth.<domain> (gateway) → Keycloak`.

Tiga database PostgreSQL 18 semuanya berjalan sebagai container (tidak butuh
PostgreSQL eksternal): `student_db`, `internal_db`, `keycloak_db`.

Produksi dirancang untuk **dua server** (Dokploy):

- **Server A** (`docker-compose.server-a.yml`): student-db, student-api, student-frontend.
- **Server B** (`docker-compose.server-b.yml`): internal-db, keycloak-db, keycloak,
  internal-api, system-monitor, api-gateway, frontend.

Kedua server dihubungkan lewat private network/VPN (gateway B ↔ student API A).
`docker-compose.dokploy.yml` adalah konfigurasi single-server **legacy**; dua
stack server-a/server-b tetap bisa dijalankan di **satu host** jika server
Excelearn hanya satu (lihat Fase 0).

---

## 2. Kebutuhan yang harus disiapkan

### 2.1 Server & runtime

| Kebutuhan | Keterangan |
| --- | --- |
| Server Linux | 1 atau 2 server. Min. 4 vCPU / 8 GB RAM / 40 GB disk per server (Keycloak + 3 PostgreSQL + Node + Chromium untuk generate PDF). |
| Docker Engine + Docker Compose v2 | Semua build & run via Compose; tidak perlu install Java/Maven/Node di host (build Keycloak & Next.js terjadi di dalam image). |
| Reverse proxy / ingress | Repository ini mendesain **Dokploy** (network eksternal `dokploy-network`). Alternatif: Traefik/Nginx sendiri, tapi Anda menyesuaikan sendiri routing domain & TLS. |
| Jaringan privat antar server (jika 2 server) | Private IP / VPN; port gateway `4101` (B) dan student-api `4001` (A) hanya boleh diakses antar server. Tidak dipakai jika single host. |
| Untuk verifikasi lokal (laptop dev) | Node.js 24 + npm 10, Docker Desktop, Git. |

### 2.2 Domain & DNS (4 subdomain, wajib)

Semua mengarah ke server/dokploy tempat gateway berada:

| Nama variabel | Contoh untuk Excelearn | Target |
| --- | --- | --- |
| `APP_DOMAIN` | `mis.excelearn.co.id` | frontend internal (port 3000) |
| `STUDENT_APP_DOMAIN` | `student.excelearn.co.id` | student frontend (port 3000) |
| `API_DOMAIN` | `api.excelearn.co.id` | api-gateway (port 4000) |
| `AUTH_DOMAIN` | `auth.excelearn.co.id` | api-gateway (route Keycloak) |

- Semua wajib **HTTPS** dengan sertifikat valid (Let's Encrypt otomatis via Dokploy).
- Domain student harus **diputuskan sebelum build** karena ditanam ke redirect
  Keycloak dan CORS.
- Opsional subdomain `lab.<domain>` jika remote lab Excelearn punya host sendiri.

### 2.3 Database (PostgreSQL 18)

Tidak perlu menyiapkan apa pun di luar Docker — 3 instance `postgres:18-alpine`
dijalankan Compose dengan volume persisten. Yang perlu disiapkan hanya:
- 3 set kredensial (`mis_student`, `mis_internal`, `mis_keycloak` + password kuat).
- Strategi **backup volume** (lihat Fase 9).

### 2.4 IAM — Keycloak (bundled, tapi perlu setup)

Keycloak 26.7.3 dibangun dari repo ini (custom provider ST-01 + theme + realm
import). Realm `mis-student-portal` diimpor **otomatis saat first start** dari
`keycloak/realm/mis-student-portal.json`. Yang perlu disiapkan:

- Username & password bootstrap admin Keycloak.
- **Rotasi 3 secret client yang ter-commit di realm JSON** (`mis-account-provisioner`,
  `mis-audit-reader`, `mis-role-reader`) — secret lama sudah terekspos di repo.
- 1 secret baru untuk client `mis-password-verifier` (dibuat via script setelah
  Keycloak jalan).
- SMTP realm untuk email reset password (dikonfigurasi manual di Admin Console,
  bukan hanya env).
- Role bisnis: `student`, `pic`, `trainer`, `sales`, `admin`, `finance`,
  `management` (otomatis dari realm import) + role admin `mis-user-provisioner`
  dan `mis-system-monitor` untuk akun operator/dev.
- Akun user awal (minimal 1 admin MIS; sisanya via flow provisioning aplikasi).

### 2.5 Object storage — Azure Blob Storage (wajib)

Kode hanya mendukung Azure Blob (`@azure/storage-blob`); **tidak ada dukungan
S3/MinIO/GCS**. Kebutuhan:

- 1 Azure Storage Account **baru milik Excelearn** (jangan pakai account
  ExecuTrain `storagewebsitetoj`).
- 3 container privat: `image`, `video`, `documents` (auto-create saat upload,
  tapi pastikan public access disabled).
- Connection string (`AZURE_STORAGE_CONNECTION_STRING`) disimpan sebagai secret.
- Digunakan untuk: gambar, video, materi course, lampiran request form & invoice,
  PDF quotation, dsb. Download via SAS URL sementara.

Jika Excelearn tidak bisa pakai Azure, satu-satunya jalan adalah refactor modul
`app/be/internal-api/src/services/azure-blob-storage.ts` (+ pemanggilnya) ke
provider lain — estimasi effort tambahan.

### 2.6 Email / SMTP (wajib)

Satu SMTP relay dipakai untuk 4 keperluan berbeda:

1. Email transaksional Internal API (quotation, notifikasi, aktivasi akun PIC/
   Trainer, dsb.) — `MAIL_*` di environment internal-api.
2. SMTP realm Keycloak (reset password) — diatur manual di Admin Console.
3. Alert system-monitor — ke `DEVELOPER_SUPPORT_EMAIL` (pakai `MAIL_*` internal-api).
4. SMTP Student API — `MAIL_*` di environment student-api.

Siapkan: SMTP host/port/user/password + alamat `from` (mis. `no-reply@excelearn.co.id`).
Bisa Brevo/SendGrid/M365/SMTP korporat. Setelah punya tenant Microsoft sendiri,
opsi **quota mailbox per-sales via Microsoft Graph** (`QUOTATION_MAIL_MODE=microsoft`)
bisa diaktifkan (perlu App Registration Entra — bisa ditunda, default `smtp`).

### 2.7 Secret yang harus di-generate (semua nilai baru, acak, ≥32 karakter)

| Secret | Dipakai di | Catatan |
| --- | --- | --- |
| `GATEWAY_SHARED_SECRET` | gateway, kedua API | **Harus identik di semua stack** |
| `SERVICE_SHARED_SECRET` | gateway, kedua API | **Harus identik di semua stack** |
| `STUDENT_DB_PASSWORD`, `INTERNAL_DB_PASSWORD`, `KEYCLOAK_DB_PASSWORD` | masing-masing DB | |
| `KEYCLOAK_BOOTSTRAP_ADMIN_USERNAME/PASSWORD` | Keycloak | Admin console |
| `KEYCLOAK_ROLE_READER_CLIENT_SECRET` | gateway | Rotasi dari realm JSON |
| `KEYCLOAK_PROVISIONER_CLIENT_SECRET` | internal-api | Rotasi dari realm JSON |
| `KEYCLOAK_AUDIT_CLIENT_SECRET` | internal-api | Rotasi dari realm JSON |
| `KEYCLOAK_PASSWORD_VERIFY_CLIENT_SECRET` | internal-api | Baru, ≥32 char |
| `AZURE_STORAGE_CONNECTION_STRING` | internal-api | Dari Azure |
| `MICROSOFT_TOKEN_ENCRYPTION_KEY` | internal-api | Hanya jika mode microsoft (base64 32-byte) |

> `NEXTAUTH_SECRET`, `KEYCLOAK_CLIENT_SECRET`, dan `CLOUDINARY_*` yang masih ada
> di beberapa `.env.example` adalah **legacy/tidak terpakai** oleh kode saat ini.

### 2.8 Aset branding Excelearn (untuk rebranding)

- Logo perusahaan (PNG, menggantikan `ExecuTrain_logo.png` di kedua frontend).
- Nama PT badan hukum + website untuk footer PDF (recap report).
- **Nomor rekening bank Excelearn** (mengganti "Bank Permata - 205129.014" di
  quotation) — wajib, ini data keuangan.
- Konfirmasi rate PPN (kode sekarang 11% public/online, 12% private/inhouse) dan
  timezone `Asia/Jakarta` masih sesuai untuk Excelearn.

### 2.9 Tidak dibutuhkan

- Redis — cache gateway `CACHE_ENABLED=false` secara default; boleh skip.
- Cloudinary — legacy, sudah diganti Azure Blob.
- MinIO/S3 — tidak didukung kode.
- Node/Java di server — semua via Docker.

---

## 3. Perubahan kode wajib sebelum deploy (rebranding ExecuTrain → Excelearn)

Karena database dibangun fresh, teks yang masuk lewat migration/seeder akan
menempel permanen. Kumpulan titik yang mengandung "ExecuTrain" / domain lama:

### 3.1 Domain & redirect (WAJIB — jika salah, login gagal)

| File | Perubahan |
| --- | --- |
| `keycloak/realm/mis-student-portal.json` | Ganti semua `https://mis.executrain.co.id` → domain MIS Excelearn di `redirectUris` & `webOrigins` client `mis-student-portal-frontend`; **tambahkan** domain production student (`https://student.excelearn.co.id/*`, `/dashboard`) di client `student-portal-frontend`; rotasi 3 field `secret`. Realm import hanya berlaku saat DB Keycloak masih kosong — pastikan benar sebelum first start. |
| `app/fe/src/ui/trainer/monitor-class/present-code/page.tsx` | `STUDENT_ATTENDANCE_URL` hardcoded `https://student-portal.executrain.co.id/attendance` → domain student Excelearn (QR presensi kelas). |
| `.env.example` (root) | Default `CORS_ORIGINS` (cosmetic, tapi rapikan). |
| `app/be/internal-api/src/config/env.ts` | Default `MAIL_FROM_NAME` "ExecuTrain" → "Excelearn" (fallback saja, env menimpa). |
| `app/be/internal-api/src/modules/certificates/certificates.service.ts` | Fallback `https://mis.executrain.co.id` untuk QR verifikasi sertifikat (aman jika `CERTIFICATE_VERIFICATION_URL` selalu diisi, tapi sebaiknya diubah juga). |
| `app/fe/src/ui/admin/manage-notifications/dialog/notification-preview-dialog.tsx` | URL contoh preview notifikasi (cosmetic). |
| `app/be/internal-api/src/modules/trainers/trainers.route.ts`, `app/fe/src/ui/trainer/my-class-list/dialog/session-plan-modal.tsx`, `app/student-fe/src/app/remote-lab/page.tsx` | Fallback `lab.executrain.co.id` → host remote lab Excelearn (atau hapus fallback). |

### 3.2 Branding & dokumen bisnis (WAJIB untuk go-live)

| File | Perubahan |
| --- | --- |
| `app/fe/public/brand/ExecuTrain_logo.png`, `app/fe/public/brand/mis-executain.png`, `app/student-fe/public/brand/ExecuTrain_logo.png` | Ganti logo (nama file boleh sama agar minim perubahan kode). |
| `app/fe/src/app/login/page.tsx`, `app/fe/src/app/forgot-password/page.tsx`, `app/fe/src/app/preview-certificate-verification/page.tsx` | Referensi logo & label "MIS ExecuTrain". |
| `app/be/internal-api/src/modules/certificates/certificates.service.ts` | Teks "ExecuTrain" pada PDF sertifikat (header/footer) + `ExecuTrain_logo.png`. |
| `app/be/internal-api/src/modules/certificates/certificates.route.ts`, `app/fe/src/ui/admin/certificates/page.tsx`, `app/fe/src/ui/admin/certificates/dialog/batch-issuance-dialog.tsx` | Nama template sertifikat "ExecuTrain" → "Excelearn". |
| `app/be/internal-api/src/modules/quotations/quotations.route.ts` | Subject/body email quotation "from ExecuTrain". |
| `app/be/internal-api/src/modules/quotations/quotation-document.ts` | `BANK_TRANSFER_DETAILS` (rekening Bank Permata) → rekening Excelearn; cek `VAT_RATE`. |
| `app/be/internal-api/src/modules/trainers/recap-report/recap-report.pdf.ts` | "PT ExecuTrain Nusantara Jaya \| www.executrain.co.id" → identitas Excelearn. |
| `app/fe/src/ui/trainer/courseware/page-flip-reader.tsx` | Watermark "ExecuTrain Student Portal". |
| 6 migration notifikasi (`202611100001`, `202611100002`, `202611180001`, `202611180002-keycloak-style-activation-email`, `202611180002-request-form-submission-email-template`, `202611180003`) | Subjek/teks "[ExecuTrain MIS]" & "Sistem MIS ExecuTrain" — **edit sebelum DB internal fresh dimigrasi** karena template tersimpan permanen. |

### 3.3 Data seed (keputusan bisnis)

- `app/be/internal-api/seeders/202612140001-seed-industry-master.cjs` — master
  Industry (16 kategori). **Disarankan jalan** (tidak mengandung data sensitif).
  Tidak di-guard `NODE_ENV=production`, harus dijalankan manual.
- `app/be/internal-api/seeders/202612140002-seed-account-master.cjs` — **ratusan
  data client ExecuTrain** (Astra, Pertamina, bank, dsb.). Ini data bisnis induk;
  keputusan Excelearn: jalankan atau mulai kosong. Jangan asal jalan tanpa
  persetujuan.
- Seeder lain (`en03-development-seed`, `seed-course`, remote-lab, pic-dev)
  menolak berjalan di `NODE_ENV=production` — hanya untuk local dev.

---

## 4. Langkah implementasi

### Fase 0 — Keputusan desain

1. **Topologi**: 2 server (sesuai desain repo, private link antar server) atau
   1 server (jalankan stack `server-a` + `server-b` di host yang sama; set
   `STUDENT_API_PRIVATE_URL` / `API_GATEWAY_PRIVATE_URL` ke IP private host,
   `DOKPLOY_NETWORK_NAME` ke network yang sama). Dengan 1 server, jangan pakai
   `docker-compose.dokploy.yml` legacy.
2. **Domain** final 4 subdomain (§2.2) + akses DNS.
3. **Azure Storage Account** baru + SMTP (§2.5–2.6).
4. **Keputusan master data** (industry/account seeder, §3.3).

### Fase 1 — Persiapan repo

1. Buat repo Git remote baru khusus Excelearn (GitHub/GitLab perusahaan anak).
2. Push branch `development` (atau `main`) ke remote baru **setelah** remote siap.
   Sampai itu, jangan push ke remote ExecuTrain.
3. Simpan semua secret di password manager/secret manager — tidak ada di repo.

### Fase 2 — Rebranding & penyesuaian domain

1. Kerjakan seluruh item §3.1 (domain) dan §3.2 (branding) sebagai satu commit
   "rebrand Excelearn".
2. Rotasi secret di `keycloak/realm/mis-student-portal.json` (3 client) sebelum
   first start production; simpan nilainya di secret manager.
3. (Opsional) rapikan `.env.example` dari variabel legacy.

### Fase 3 — Verifikasi lokal (di laptop, sebelum sentuh server)

```bash
npm install
# salin & isi semua env local:
#   .env.example -> .env
#   gateway/.env.example -> gateway/.env
#   keycloak/.env.example -> keycloak/.env
#   app/fe/.env.example -> app/fe/.env
#   app/be/student-api/.env.example -> app/be/student-api/.env
#   app/be/internal-api/.env.example -> app/be/internal-api/.env

# hosts file (Windows): 127.0.0.1 auth.localhost api.localhost
npm run config          # validasi compose
docker compose up -d --build
npm run migrate         # migrasi kedua database
# jangan npm run seed di lokal yang akan dipakai demo klien; seed hanya dummy
```

Validasi minimal: login Keycloak (`http://localhost:8080`, realm
`mis-student-portal`), login kedua frontend, buat user test + role, tes upload
file (pastikan `AZURE_STORAGE_CONNECTION_STRING` account baru bekerja), generate
quotation PDF + email SMTP, generate sertifikat, cek QR verifikasi.

### Fase 4 — Persiapan server & ingress

1. Install Docker + Compose v2 di server (A/B atau satu host).
2. Install Dokploy (atau siapkan Traefik/Nginx + TLS sendiri).
3. Buat network eksternal `dokploy-network`.
4. Setup DNS 4 subdomain → server; issue TLS via Dokploy.
5. (Jika 2 server) siapkan private network/VPN + firewall:
   - A: izinkan port `4001` hanya dari IP private B.
   - B: izinkan port `4101` hanya dari IP private A.
   - Jangan expose port database (5432) ke publik.

### Fase 5 — Environment production

Di Dokploy (atau file `.env.server` untracked di server), salin dari
`.env.server-a.example` / `.env.server-b.example` dan isi:

- Domain 4 subdomain, `CORS_ORIGINS=https://mis.<d>,https://student.<d>`,
  `ENABLE_HSTS=true`, `TRUST_PROXY_HOPS=1`.
- IP private (jika 2 server): `STUDENT_API_BIND_IP`, `STUDENT_API_PRIVATE_URL`,
  `GATEWAY_BIND_IP`, `API_GATEWAY_PRIVATE_URL`.
- DB name/user/password 3×, `GATEWAY_SHARED_SECRET` + `SERVICE_SHARED_SECRET`
  (identik antar stack).
- `KEYCLOAK_BOOTSTRAP_ADMIN_*`, secret client Keycloak hasil rotasi
  (`ROLE_READER`, `PROVISIONER`, `AUDIT`).
- `MAIL_*` + `DEVELOPER_SUPPORT_EMAIL`, `AZURE_STORAGE_*`,
  `CERTIFICATE_VERIFICATION_URL` (otomatis dari `APP_DOMAIN` di compose).
- `QUOTATION_MAIL_MODE=smtp` dulu; `MICROSOFT_*` ditunda.

Validasi sebelum up:

```bash
docker compose --env-file .env.server -f docker-compose.server-a.yml config
docker compose --env-file .env.server -f docker-compose.server-b.yml config
```

### Fase 6 — Build & deploy

Urutan untuk **dua server** (single host: sama, project name beda per stack):

```bash
# Server A
docker compose --env-file .env.server -f docker-compose.server-a.yml \
  --profile migration run --build --rm migrate-student
docker compose --env-file .env.server -f docker-compose.server-a.yml up -d --build

# Server B
docker compose --env-file .env.server -f docker-compose.server-b.yml \
  --profile migration run --build --rm migrate-internal
docker compose --env-file .env.server -f docker-compose.server-b.yml up -d --build
```

Routing domain di Dokploy:

- Server A: `STUDENT_APP_DOMAIN` → `student-frontend:3000`.
- Server B: `APP_DOMAIN` → `frontend:3000`; `API_DOMAIN` & `AUTH_DOMAIN` →
  `api-gateway:4000`.

Catatan:

- Migration adalah service one-off profile `migration` — tidak otomatis jalan
  saat redeploy biasa.
- Gunakan **commit SHA yang sama** di kedua stack.
- Container `system-monitor` ikut jalan di B dan butuh SMTP untuk alert.

### Fase 7 — Konfigurasi Keycloak pasca-deploy

Setelah stack B healthy (realm terimport di first start):

1. Login Admin Console `https://auth.<domain>` (bootstrap admin).
2. **Rotasi secret** 3 client confidential (`mis-role-reader`,
   `mis-account-provisioner`, `mis-audit-reader`) jika belum dirotasi lewat realm
   JSON; samakan nilainya dengan env gateway/internal-api, lalu recreate container
   terkait (`docker compose ... up -d --force-recreate api-gateway internal-api`).
3. Jalankan script pembuat client `mis-password-verifier`:
   ```bash
   docker compose --env-file .env.server -f docker-compose.server-b.yml exec -T \
     internal-api node ../keycloak/../../keycloak/scripts/configure-password-verifier.cjs
   # env: KEYCLOAK_ADMIN_URL=http://keycloak:8080, KEYCLOAK_ADMIN_USERNAME,
   # KEYCLOAK_ADMIN_PASSWORD, KEYCLOAK_PASSWORD_VERIFY_CLIENT_SECRET
   ```
4. **Realm settings → Email**: isi SMTP (host, port, user, password, from).
   Tes kirim email dari console. (Env `MAIL_*` Keycloak tidak otomatis mengatur realm.)
5. Verifikasi brute-force: On, max 10 failure, wait 300 s, permanent lockout Off
   (seharusnya sudah dari realm JSON).
6. **Events**: aktifkan user + admin events, Include Representation **off**,
   retention ≥ 400 hari (untuk audit `mis-audit-reader`).
7. Verifikasi service-account roles:
   - `mis-role-reader` SA → `realm-management.view-users` saja.
   - `mis-account-provisioner` SA → `realm-management.manage-users` +
     `view-realm`, Full Scope Allowed off.
   - `mis-audit-reader` SA → `realm-management.view-events` saja.
8. Verifikasi client browser: redirect URI & web origin sesuai domain production
   (mis. & student), PKCE S256, tanpa client secret.
9. Buat user awal: 1 `admin` MIS, operator dengan `mis-user-provisioner`,
   akun dev dengan `mis-system-monitor`, dan user uji per role.
10. Jalankan seeder master data yang disetujui (industry, dan account bila
    disetujui) — lewat container internal-api dengan `npx sequelize-cli db:seed`.

### Fase 8 — Validasi end-to-end (checklist go-live)

- [ ] `https://api.<domain>/health` 200 dari internet.
- [ ] Login MIS (`https://mis.<d>`) untuk tiap role internal; menu sesuai role.
- [ ] Login Student (`https://student.<d>`); attendance, elearning, certificate.
- [ ] PIC activation link dari email → set password → masuk student portal.
- [ ] Forgot password → email sampai → reset berhasil (provider ST-01).
- [ ] Quotation: create → PDF tergenerate (Chromium) → email terkirim → upload
      ke Azure Blob sukses → download SAS sukses.
- [ ] Sertifikat: issue → PDF + QR → scan QR → halaman verifikasi valid.
- [ ] Upload materi (image/video/document) ke Azure container baru.
- [ ] Recaptcha tidak ada; cek rate limit gateway aktif (`429` saat spam).
- [ ] Gateway menolak token user disabled (fail-closed, tes disable user di KC).
- [ ] system-monitor: matikan sengaja satu service → incident tercatat → email
      alert masuk ke `DEVELOPER_SUPPORT_EMAIL`.
- [ ] Brute force: 10× password salah → akun terkunci 5 menit.
- [ ] Cetak/unduh recap report trainer — branding Excelearn, tidak ada sisa
      "ExecuTrain".
- [ ] Tidak ada referensi domain `executrain.co.id` yang reachable dari UI,
      email, atau PDF.

### Fase 9 — Operasional & handover

1. **Backup**: `docker run --rm -v <project>_internal-db-data:/data -v $(pwd):/backup alpine tar czf backup.tgz /data` terjadwal (atau pg_dump per DB) + backup volume `keycloak-db-data` & `student-db-data`; retensi disepakati.
2. **Rotasi secret** berkala + pencatatan di secret manager.
3. Update `DEVELOPER_SUPPORT_EMAIL` ke tim Excelearn.
4. Sinkronisasi upstream: jika ExecuTrain terus mengembangkan repo induk,
   tentukan strategi merge (cherry-pick per fitur vs fork permanen).
5. Monitoring: log container (`docker compose logs`), alert system-monitor,
   health endpoint.

---

## 5. Checklist variabel environment production

**Server A (stack student):**
`DOKPLOY_NETWORK_NAME, STUDENT_APP_DOMAIN, API_DOMAIN, AUTH_DOMAIN,
STUDENT_API_BIND_IP, STUDENT_API_PORT, API_GATEWAY_PRIVATE_URL,
STUDENT_DB_NAME/USER/PASSWORD, GATEWAY_SHARED_SECRET, SERVICE_SHARED_SECRET,
MAIL_* (student-api SMTP)`

**Server B (stack internal):**
`DOKPLOY_NETWORK_NAME, APP_DOMAIN, STUDENT_APP_DOMAIN, API_DOMAIN, AUTH_DOMAIN,
CORS_ORIGINS, ENABLE_HSTS, TRUST_PROXY_HOPS, GATEWAY_BIND_IP,
GATEWAY_PRIVATE_PORT, STUDENT_API_PRIVATE_URL, INTERNAL_DB_*,
KEYCLOAK_DB_*, KEYCLOAK_BOOTSTRAP_ADMIN_*, GATEWAY_SHARED_SECRET,
SERVICE_SHARED_SECRET, KEYCLOAK_AUDIENCES, KEYCLOAK_PROVISIONER_CLIENT_ID/SECRET,
KEYCLOAK_PASSWORD_VERIFY_CLIENT_ID/SECRET, KEYCLOAK_TRAINER_ACTIVATION_*,
KEYCLOAK_AUDIT_*, DEVELOPER_SUPPORT_EMAIL, MAIL_*, AZURE_STORAGE_*, (opsional
QUOTATION_MAIL_MODE + MICROSOFT_*)`

**Runtime Keycloak (env-file/Dokploy):** `KC_HOSTNAME(=_ADMIN), KC_DB_URL_*,
KC_PROXY_HEADERS=xforwarded, KC_HEALTH_ENABLED=true, KC_BOOTSTRAP_ADMIN_*`.
SMTP realm tetap diatur manual di Admin Console.

---

## 6. Catatan keamanan penting

1. **3 secret client Keycloak ter-commit di `keycloak/realm/mis-student-portal.json`**
   — rotasi wajib untuk deployment Excelearn.
2. Jangan commit `.env`, `.env.server`, atau nilai rahasia apa pun; file tersebut
   sudah di-`.gitignore`.
3. Gateway memvalidasi ulang role & sesi ke Keycloak tiap request dan fail-closed
   (503) saat Keycloak down — pastikan uptime Keycloak & DB-nya terjaga.
4. Port database tidak boleh dipublish ke publik; hanya gateway (via Dokploy)
   yang publik. Student-api & gateway private port hanya antar server.
5. Semua komunikasi gateway ↔ backend dilindungi `GATEWAY_SHARED_SECRET` /
   `SERVICE_SHARED_SECRET` — jangan pernah sama dengan realm secret Keycloak.
6. Seeder development (user password `123`, email `@M365x90527621.OnMicrosoft.com`)
   hanya untuk lokal — **jangan** dijalankan di production.
