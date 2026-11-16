# MIS-StudentPortal

Monorepo untuk Student Portal dan MIS. Project ini menjalankan frontend, API
gateway, dua backend, Keycloak sebagai IAM/SSO, serta tiga database PostgreSQL.

## Arsitektur

- `app/fe` — frontend internal berbasis Next.js
- `app/student-fe` — frontend student berbasis Next.js
- `gateway` — Express API Gateway
- `app/be/student-api` — API untuk student/PIC dan database student
- `app/be/internal-api` — API untuk trainer, sales, admin, finance, management,
  dan database internal
- `keycloak` — IAM/SSO dan realm `mis-student-portal`
- `packages/*` — shared types, config, logger, auth, API client, dan UI

Alur request:

```text
Browser -> Frontend -> api.localhost:4000 -> Backend API -> PostgreSQL
                         auth.localhost:4000 -> Keycloak
```

Business API tidak dibuat di Next.js `app/api`, kecuali endpoint NextAuth.
Gateway tidak memiliki database bisnis. `student-api`, `internal-api`, dan
Keycloak masing-masing hanya menggunakan database PostgreSQL-nya sendiri.

Pengiriman quotation dapat menggunakan SMTP bersama atau mailbox Microsoft 365
milik masing-masing sales. Lihat [panduan quotation](docs/quotation-workflow.md)
untuk konfigurasi, migrasi, dan koneksi mailbox.

## Prasyarat

Install dan pastikan perintah berikut tersedia:

- Node.js dan npm
- Docker Desktop dengan Docker Compose v2
- Git

Jalankan dari root repository. Pada Windows, buka PowerShell atau Command
Prompt di folder project.

## Instalasi local

### 1. Siapkan environment

File `.env` digunakan untuk Compose local dan file `.env` di setiap service
digunakan untuk runtime backend. File environment berisi credential dan tidak
boleh di-commit.

Salin template berikut jika file local belum tersedia:

```text
.env.example                     -> .env
gateway/.env.example              -> gateway/.env
keycloak/.env.example             -> keycloak/.env
app/fe/.env.example               -> app/fe/.env
app/be/student-api/.env.example   -> app/be/student-api/.env
app/be/internal-api/.env.example  -> app/be/internal-api/.env
```

Isi seluruh nilai `CHANGE_ME`. Pastikan nilai database pada root `.env` sama
dengan nilai pada `.env` backend yang bersangkutan.

Untuk konfigurasi local yang digunakan saat ini, gunakan port frontend internal
`3100` karena port host `3000` dapat dipakai proses lain:

```dotenv
FRONTEND_PORT=3100
STUDENT_FRONTEND_PORT=3001
GATEWAY_PORT=4000
KEYCLOAK_PORT=8080
```

Jika `auth.localhost` atau `api.localhost` tidak resolve di Windows, tambahkan
ke `C:\Windows\System32\drivers\etc\hosts` menggunakan hak Administrator:

```text
127.0.0.1 auth.localhost
127.0.0.1 api.localhost
```

### 2. Install dependency

```bash
npm install
```

Project menggunakan npm workspaces. Jalankan command npm dari root repository
agar workspace dan lockfile digunakan dengan benar.

### 3. Validasi konfigurasi Compose

```bash
npm run config
```

Jika command selesai tanpa error, konfigurasi Compose dan interpolasi
environment valid.

### 4. Jalankan seluruh service

Untuk startup normal:

```bash
npm run dev
```

Command tersebut menjalankan `docker compose up --build`. Untuk rebuild penuh
tanpa cache:

```bash
npm run dev:rebuild
```

Alternatif langsung menggunakan Docker Compose:

```bash
docker compose up -d --build
```

Development image menggunakan watcher dan bind mount source code, sehingga
perubahan kode dapat dipantau tanpa build production Next.js.

### 5. Periksa status dan log

```bash
npm run ps
npm run logs
```

Command Docker Compose yang berguna:

```bash
docker compose ps
docker compose logs -f frontend
docker compose logs -f internal-api
docker compose logs -f student-api
docker compose restart frontend
```

## URL local

| Komponen | URL |
| --- | --- |
| Frontend internal | http://localhost:3100 |
| Frontend student | http://localhost:3001 |
| Gateway API | http://api.localhost:4000 |
| Gateway health | http://api.localhost:4000/health |
| Keycloak | http://localhost:8080 |
| Keycloak melalui gateway | http://auth.localhost:4000 |

Setelah Keycloak berjalan, gunakan realm `mis-student-portal`. Buat user test
dan berikan role yang sesuai sebelum mencoba login dari frontend.

## Migrasi database

Pastikan container database dan API sudah berjalan, lalu jalankan:

```bash
npm run migrate
```

Atau jalankan per database:

```bash
npm run migrate:student
npm run migrate:internal
```

Script root menjalankan Sequelize CLI di dalam container workspace yang benar.
Jangan menjalankan `npm run migrate` dari dalam container tanpa workspace jika
command tersebut merujuk ke script root.

Untuk deployment production, migrasi dijalankan melalui service migration pada
Compose server, bukan dari komputer developer. Lihat bagian [Deployment
production](#deployment-production).

## Seed data development

Seed hanya untuk development/test dan tidak membuat user atau subject Keycloak:

```bash
npm run seed
```

Atau per database:

```bash
npm run seed:internal
npm run seed:student
```

Seeder development menolak berjalan saat `NODE_ENV=production`. Seeder dapat
dijalankan ulang tanpa membuat data duplikat.

### Seed user Keycloak

Setelah Keycloak berjalan, buat user development dari daftar seed:

```bash
npm run seed:keycloak
```

Script membaca akun bootstrap dari `keycloak/.env` dan menggunakan password
`123` untuk semua user secara default. Password dapat diganti tanpa mengubah
script:

```powershell
$env:SEED_USER_PASSWORD = "password-development-yang-kuat"
npm run seed:keycloak
```

Seed ini idempotent: user yang sudah ada akan diperbarui dan role bisnisnya
disamakan. User dengan role `admin` menerima seluruh role bisnis:
`student`, `pic`, `trainer`, `sales`, `admin`, `finance`, dan `management`.
User lainnya hanya menerima role pada tabel seed. Akun dan password ini hanya
untuk local development; jangan jalankan seed ini pada production. Request ke
Keycloak memiliki timeout 15 detik dan akan dicoba ulang maksimal tiga kali jika
koneksi terputus.

Daftar akun yang dibuat:

| Nama | Username/email | Role |
| --- | --- | --- |
| Adele Vance | `AdeleV@M365x90527621.OnMicrosoft.com` | `trainer` |
| Alex Wilber | `AlexW@M365x90527621.OnMicrosoft.com` | `trainer` |
| Allan Deyoung | `AllanD@M365x90527621.OnMicrosoft.com` | `trainer` |
| Christie Cline | `ChristieC@M365x90527621.OnMicrosoft.com` | `trainer` |
| Debra Berger | `DebraB@M365x90527621.OnMicrosoft.com` | `sales` |
| Diego Siciliani | `DiegoS@M365x90527621.OnMicrosoft.com` | `sales` |
| Grady Archie | `GradyA@M365x90527621.OnMicrosoft.com` | seluruh role bisnis |
| Irvin Sayers | `IrvinS@M365x90527621.OnMicrosoft.com` | seluruh role bisnis |
| Isaiah Langer | `IsaiahL@M365x90527621.OnMicrosoft.com` | `finance` |
| Johanna Lorenz | `JohannaL@M365x90527621.OnMicrosoft.com` | `finance` |
| Joni Sherman | `JoniS@M365x90527621.OnMicrosoft.com` | seluruh role bisnis |
| Lee Gu | `LeeG@M365x90527621.OnMicrosoft.com` | `management` |
| Lidia Holloway | `LidiaH@M365x90527621.OnMicrosoft.com` | `management` |
| Megan Bowen | `MeganB@M365x90527621.OnMicrosoft.com` | `student` |
| Miriam Graham | `MiriamG@M365x90527621.OnMicrosoft.com` | `student` |
| Nestor Wilke | `NestorW@M365x90527621.OnMicrosoft.com` | `student` |
| Patti Fernandez | `PattiF@M365x90527621.OnMicrosoft.com` | `pic` |
| Pradeep Gupta | `PradeepG@M365x90527621.OnMicrosoft.com` | `pic` |
| Yudi Prasetya (PIC ExecuTrain) | `pic@executrain.co.id` | `pic` |

Semua akun pada tabel menggunakan password default `123` jika
`SEED_USER_PASSWORD` tidak diatur. Ganti password tersebut sebelum login atau
jalankan seed dengan password development yang lebih kuat. Password seed tidak
boleh digunakan pada production.

Untuk policy Industry pada database internal yang baru, jalankan:

```bash
docker compose exec -T internal-api npx sequelize-cli db:seed \
  --seed 202610060001-seed-industry-access.cjs \
  --config config/database.cjs
```

Policy tersebut memberi akses CRUD Industry kepada Sales dan akses read kepada
Admin, Finance, dan Management. Tanpa policy ini endpoint Industry menolak
request dengan HTTP 403.

## Penggunaan service secara langsung

Jika hanya ingin menjalankan frontend di luar Docker, gunakan script workspace:

```bash
npm run dev:internal
npm run dev:student
```

Backend dan dependency infrastrukturnya tetap harus tersedia. Untuk operasi
normal, gunakan Compose agar hostname service seperti `student-db`,
`internal-db`, dan `keycloak` dapat di-resolve oleh container.

## Shutdown dan reset local

Hentikan container tanpa menghapus data database:

```bash
npm run down
```

Hapus container dan volume database hanya jika ingin membuat database local
benar-benar baru. Perintah ini menghapus data local secara permanen:

```bash
docker compose down -v
```

Setelah reset volume, jalankan kembali:

```bash
docker compose up -d --build
npm run migrate
npm run seed
```

## Deployment production

Deployment production utama menggunakan dua server:

- `docker-compose.server-a.yml` — student database, student API, dan student
  frontend
- `docker-compose.server-b.yml` — internal database, Keycloak, internal API,
  internal frontend, dan gateway

Gunakan `.env.server` hanya pada server dan jangan commit file tersebut.
Pastikan secret yang sama untuk komunikasi antarservice tersedia di server
yang membutuhkan, termasuk `GATEWAY_SHARED_SECRET` dan
`SERVICE_SHARED_SECRET`. Domain publik, IP bind, database credential, SMTP,
Cloudinary, dan credential Keycloak harus diisi sesuai environment production.

Validasi konfigurasi di masing-masing server:

```bash
docker compose --env-file .env.server \
  -f docker-compose.server-a.yml config

docker compose --env-file .env.server \
  -f docker-compose.server-b.yml config
```

Build dan start service:

```bash
docker compose --env-file .env.server \
  -f docker-compose.server-a.yml up -d --build

docker compose --env-file .env.server \
  -f docker-compose.server-b.yml up -d --build
```

Jalankan migrasi menggunakan profile `migration` setelah database healthy:

```bash
docker compose --env-file .env.server \
  -f docker-compose.server-a.yml \
  --profile migration run --rm migrate-student

docker compose --env-file .env.server \
  -f docker-compose.server-b.yml \
  --profile migration run --rm migrate-internal
```

Periksa status production:

```bash
docker compose --env-file .env.server \
  -f docker-compose.server-a.yml ps

docker compose --env-file .env.server \
  -f docker-compose.server-b.yml ps
```

`docker-compose.dokploy.yml` adalah konfigurasi legacy single-server. Untuk
deployment baru gunakan konfigurasi server-a dan server-b.

## System error monitoring

Container `system-monitor` memeriksa gateway, kedua API, database, dan Keycloak
setiap 30 detik. Dua kegagalan berturut-turut membuka incident dan dapat
mengirim email. Lima response 5xx dalam lima menit dikelompokkan per service
dan endpoint.

Konfigurasi penerima ada di root `.env` melalui `DEVELOPER_SUPPORT_EMAIL`.
SMTP dibaca dari `app/be/internal-api/.env` melalui `MAIL_HOST`, `MAIL_PORT`,
`MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_ENCRYPTION`, dan `MAIL_FROM_ADDRESS`.
Tanpa recipient atau konfigurasi SMTP, incident tetap dicatat di log container.

## Troubleshooting

### Port 3000 sudah digunakan

Error:

```text
Bind for 0.0.0.0:3000 failed: port is already allocated
```

Gunakan `FRONTEND_PORT=3100` pada root `.env`, lalu recreate frontend:

```bash
docker compose up -d --force-recreate frontend
```

Verifikasi port yang digunakan:

```bash
docker compose ps frontend
```

### Container berjalan tetapi API gagal

Periksa urutan startup dan log service:

```bash
docker compose ps
docker compose logs --tail=200 internal-api
docker compose logs --tail=200 student-api
docker compose logs --tail=200 api-gateway
```

Pastikan backend menggunakan hostname Docker (`student-db`, `internal-db`,
`keycloak`), bukan `localhost`.

### Environment tidak terbaca

Validasi hasil interpolasi Compose:

```bash
docker compose config
```

Pastikan root `.env` berada di folder yang sama dengan
`docker-compose.yml`, sedangkan environment runtime backend berada di folder
service masing-masing.

## Keamanan dan file environment

Semua file `.env` dan `.env.server` diabaikan oleh Git. Jangan menyimpan
credential production di repository atau membagikannya melalui chat/log.
Credential yang pernah terekspos harus segera dirotasi, termasuk password
database, secret gateway, secret Keycloak, SMTP, dan Cloudinary.

## Package lock

`package-lock.json` dibuat dan diperbarui melalui `npm install` dari root
repository. Commit lockfile bersama perubahan dependency agar instalasi
developer dan build production konsisten.
