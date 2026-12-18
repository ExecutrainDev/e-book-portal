# Deployment Single-Server / Single-Database (Instance Pitching)

Mode deployment sementara untuk pitching di **satu Docker host** dengan **satu
instance PostgreSQL eksternal** dan **satu database** yang dibagi menjadi tiga
schema (`student`, `internal`, `keycloak`). Tujuannya hemat resource: tidak ada
container database di host, cukup satu koneksi ke DB eksternal.

> Ini adalah mode ringkas dari panduan lengkap
> [`excelearn-redeployment.md`](./excelearn-redeployment.md) — kebutuhan
> branding, secret rotation, Azure Blob, dan SMTP di sana tetap berlaku.

---

## 1. Arsitektur

| Layanan (docker-compose.single.yml) | Fungsi |
| --- | --- |
| `keycloak` | Keycloak 26 + provider ST-01, realm `mis-student-portal`, schema `keycloak` |
| `student-api` :4001 | API student/PIC (Sequelize, schema `student`) |
| `internal-api` :4002 | API internal (Sequelize, schema `internal`) |
| `system-monitor` | Health check berkala semua layanan |
| `api-gateway` :4000 | Gateway publik (API + auth), satu-satunya entrypoint |
| `frontend` :3000 | MIS internal (Next.js) |
| `student-frontend` :3000 | Portal student (Next.js) |

- Ingress lewat network eksternal `dokploy-network` (dibuat Dokploy / manual).
- Port host hanya di-publish ke `127.0.0.1` (untuk akses debug); trafik produksi
  lewat dokploy-network.
- Database **tidak** dijalankan Compose; semua layanan connect ke
  `DB_HOST:DB_PORT` (mis. `43.157.243.172:5434`).

## 2. Satu database, tiga schema — cara kerjanya

Bootstrap: `infrastructure/database-bootstrap/01-single-db-schemas.sql`
(template dengan variabel psql, jalankan sebagai superuser):

```bash
psql "postgresql://SUPERUSER@DB_HOST:5434/postgres" \
  -f infrastructure/database-bootstrap/01-single-db-schemas.sql \
  -v db_name=mis_db \
  -v student_password=... -v internal_password=... -v keycloak_password=...
```

Script membuat:

- 3 role LOGIN (`mis_student`, `mis_internal`, `mis_keycloak`) dengan password masing-masing;
- 3 schema dengan owner role terkait;
- `ALTER ROLE ... IN DATABASE ... SET search_path` per role → semua query
  SQL biasa (model Sequelize, raw SQL, migrasi) otomatis jatuh ke schema yang benar
  **tanpa perubahan kode**.

Dua pengecualian yang sudah ditangani:

1. **Sequelize 6 PostgreSQL `addColumn`/`removeColumn`** meng-hardcode qualifier
   `"public".<tabel>` ketika instance tidak punya opsi schema. Karena itu
   `config/database.cjs` kedua API kini membaca `DB_SCHEMA` (env) dan
   meneruskannya sebagai opsi instance schema — hanya aktif jika env diisi
   (deployment dedicated-database produksi tidak berubah perilaku).
   Inilah env `STUDENT_DB_SCHEMA` / `INTERNAL_DB_SCHEMA` di compose.
2. **Keycloak** menerima `KC_DB_SCHEMA=keycloak` langsung (fitur bawaan).

Keycloak memakai JDBC pooling — pastikan `max_connections` server DB memadai.

## 3. Urutan migrasi database fresh (sudah dibenahi)

`package.json` internal-api mendefinisikan `npm run migrate` =
`migrate:personal-students && db:migrate`. Pada database **kosong** urutan ini
gagal (script personal-students butuh tabel + seed industry "Personal" yang
belum ada). Karena itu service `migrate-internal` di compose menjalankan rantai
fresh-DB yang benar:

1. `npx sequelize-cli db:migrate` — buat semua tabel (~90 migrasi);
2. seed `202612140001-seed-industry-master.cjs` — master data industry
   (termasuk `IND-PERSONAL`, wajib ada untuk alur student personal);
3. `npm run migrate:personal-students` — buat akun "Personal" (idempotent;
   no-op bila sudah ada).

Seeder `202612140002-seed-account-master.cjs` (daftar akun klien ExecuTrain)
**tidak** dijalankan otomatis — jalankan manual bila diperlukan.

## 4. Langkah deploy di server

```bash
# 0) network ingress (bila belum ada)
docker network create dokploy-network

# 1) clone repo deploy + checkout branch
git clone https://github.com/ExecutrainDev/e-book-portal.git
cd e-book-portal && git checkout development   # atau main

# 2) env file (nilai riil: domain pitch, password DB, shared secret, dsb.)
#    DB_HOST bisa diisi IP publik server atau host.docker.internal
#    (single-host; extra_hosts sudah disiapkan di compose).
cp .env.server-single.example .env.server-single
vi .env.server-single

# 3) migrasi (idempotent — aman diulang)
docker compose -p mis-single --env-file .env.server-single \
  -f docker-compose.single.yml --profile migration run --build --rm migrate-student
docker compose -p mis-single --env-file .env.server-single \
  -f docker-compose.single.yml --profile migration run --build --rm migrate-internal

# 4) jalankan stack
docker compose -p mis-single --env-file .env.server-single \
  -f docker-compose.single.yml up -d --build
```

Dengan Dokploy: arahkan deployment ke repo ini, gunakan compose file
`docker-compose.single.yml` + env dari langkah 2, aktifkan routing domain dengan
mengisi `TRAEFIK_ENABLE=true` plus empat variabel `TRAEFIK_*_HOST`
(internal / student-portal / api / auth). Router `auth` dan `api` dua-duanya
menunjuk gateway yang sama — gateway mem-proxy path Keycloak
(`/realms`, `/resources`, `/admin`) dengan host kanonik `AUTH_DOMAIN`.

## 5. Realm Keycloak & redirect URI

`keycloak/realm/mis-student-portal.json` berisi redirect URI
`http://localhost:3100/*` dan `http://localhost:3101/*`. Realm diimpor **hanya
saat schema `keycloak` masih kosong** (start pertama). Jadi sebelum start
pertama:

- ganti redirect URI di realm JSON menjadi domain pitch yang sebenarnya, **atau**
- start dulu, lalu ubah lewat Keycloak Admin Console
  (`https://<auth-domain>/admin`, login bootstrap admin).

Client secret di realm JSON adalah secret yang ter-commit di repo — wajib
dirotasi sebelum instance dipakai bukan sekadar pitching (lihat §3.1–3.2
panduan redeployment).

## 5a. Penyimpanan file: MinIO (S3) sebagai pengganti Azure Blob

Layanan upload/download file (internal-api) mendukung dua backend:

- **Azure Blob Storage** (default, perilaku asli ExecuTrain) — aktif saat
  `AZURE_STORAGE_CONNECTION_STRING` terisi.
- **S3-compatible / MinIO** — aktif saat `S3_ENDPOINT`, `S3_ACCESS_KEY`, dan
  `S3_SECRET_KEY` terisi; **mendahului** Azure bila keduanya terisi.

Yang perlu diketahui:

- Endpoint S3 **wajib bisa diakses publik via HTTPS** (mis.
  `https://s3.notu.dev`) karena URL presigned dibaca langsung oleh browser
  pengguna; endpoint `http://` akan diblokir browser sebagai mixed-content.
- Nama bucket memakai variabel yang sama dengan Azure
  (`AZURE_STORAGE_IMAGE_CONTAINER` dst., default `image`/`video`/`documents`)
  dan dibuat otomatis saat upload pertama.
- Format `blobKey` di database (`container/nama-file`) tidak berubah, jadi
  data lama Azure tetap valid bila suatu saat kembali ke Azure.
- Klien S3 adalah modul ringan tanpa dependensi npm baru
  (`app/be/internal-api/src/services/s3-minio-storage.ts`), jadi image Docker
  tidak perlu di-build ulang dengan package tambahan.
- Upload memakai conditional write (`If-None-Match`): menimpa file bernama
  sama akan ditolak (409), sama seperti perilaku Azure.

Contoh nilai env (instance pitching Excelearn saat ini memakai MinIO di
Dokploy yang diekspos lewat `https://s3.notu.dev`):

```env
AZURE_STORAGE_CONNECTION_STRING=
S3_ENDPOINT=https://s3.notu.dev
S3_REGION=us-east-1
S3_ACCESS_KEY=<akun layanan MinIO>
S3_SECRET_KEY=<secret akun layanan MinIO>
```

## 6. Status database pitching saat ini (catatan)

Database `mis_db` di `43.157.243.172:5434` sudah dibootstrap (role + schema +
search_path) dan **schema `student` sudah termigrasi penuh** dari gladi resik
lokal. Schema `internal` dan `keycloak` masih kosong — akan diisi oleh langkah
3–4 di atas. Password tiap role tersimpan terpisah (tidak di repo).

## 7. Catatan keamanan

- **Rotasi password superuser DB** — string koneksi superuser pernah dibagikan
  via chat; ganti segera.
- Firewall DB: izinkan koneksi hanya dari IP server deploy (dan IP developer
  bila masih perlu akses psql).
- `ports:` di compose hanya expose `127.0.0.1` — jangan ubah ke `0.0.0.0`.
- Backup satu database cukup: `pg_dump mis_db` mencakup ketiga schema.
