# NokStore

Toko nomor virtual & OTP (Nokos API + ByFast QRIS) + Admin Console.

## Struktur (ringkas)

```
public/           → UI toko (index.html + store.js)
src/app/api/      → SEMUA endpoint API  ← lihat src/app/api/README.md
src/lib/          → logika bisnis
src/app/admin/    → halaman Admin Console
STRUCTURE.md      → peta folder lengkap
```

## API (folder khusus)

Semua file API ada di **`src/app/api/`**:

| Path | Fungsi |
|------|--------|
| `/api/auth` | Login / daftar / logout user toko |
| `/api/nokos` | Layanan, harga, beli nomor, OTP, deposit QRIS |
| `/api/admin/*` | Dashboard, order, deposit, user, redis, audit |
| `/api/settings` | Pengaturan toko |
| `/api/webhook/*` | Callback payment |

Detail: [`src/app/api/README.md`](src/app/api/README.md)

## Env (Vercel)

| Key | Wajib | Keterangan |
|-----|-------|------------|
| `ADMIN_PASSWORD` | ya | password admin (default dev bisa diganti) |
| `ADMIN_USERNAME` | opsional | default `admin` |
| `ADMIN_SESSION_SECRET` | ya | min 32 karakter acak |
| `NOKOS_API_KEY` | ya | supplier nomor |
| `BYFAST_API_TOKEN` | ya | payment QRIS |
| `UPSTASH_REDIS_REST_URL` / `TOKEN` | ya | storage user/saldo |
| `DATABASE_URL` | opsional | Postgres permanent |

## Admin

- Login lewat form toko: username `admin` + password dari env  
  **atau** `/admin/login`
- Setelah login: dashboard, order, deposit, kredit user, settings

## Deploy

```bash
npm i
npx prisma generate   # jika pakai DB
npm run build
```

Vercel: Framework **Next.js**, root `.`

## Alur deposit

1. User top up QRIS di toko
2. Pembayaran terdeteksi → saldo masuk akun user (wallet toko)
3. Saldo Nokos (supplier) terpisah — isi manual di provider
