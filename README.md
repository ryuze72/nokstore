# NokStore

Toko nomor virtual & OTP (Nokos API + ByFast QRIS) + Admin Console.

## Struktur admin

```
src/app/admin/
  login/page.tsx          # Login admin (cookie httpOnly)
  page.tsx                # Dashboard
  orders/page.tsx
  deposits/page.tsx
  users/page.tsx
  pricing/page.tsx
  settings/page.tsx
  audit/page.tsx
  layout.tsx
  admin.css
src/app/api/admin/
  auth/login|logout
  dashboard|users|deposits|orders|audit
src/lib/
  db.ts user-store.ts admin-auth.ts admin-session.ts audit.ts
src/middleware.ts
prisma/schema.prisma
```

## Env (Vercel)

| Key | Wajib | Keterangan |
|-----|-------|------------|
| `DATABASE_URL` | untuk user permanent | Postgres Neon/Supabase |
| `ADMIN_PASSWORD` | ya | fallback login admin |
| `ADMIN_PASSWORD_HASH` | disarankan | bcrypt hash |
| `ADMIN_SESSION_SECRET` | ya | min 32 karakter acak |
| `NOKOS_API_KEY` | ya | supplier |
| `BYFAST_API_TOKEN` | ya | payment |

Generate hash:
```bash
node -e "console.log(require('bcryptjs').hashSync('arga',12))"
```

## Database (user permanent)

1. Buat DB gratis di [Neon](https://console.neon.tech)
2. Set `DATABASE_URL` di Vercel
3. Lokal: `npm i && npx prisma db push`
4. Redeploy

Tanpa `DATABASE_URL`, user masih jalan di memori (hilang saat cold start).

## Deploy

```bash
npm i
npx prisma generate
npx prisma db push   # jika DATABASE_URL ada
npm run build
```

Vercel: Framework Next.js, Root `.`, install `npm install`.

## Admin

- URL: `/admin/login`
- Password: `ADMIN_PASSWORD` (default dev: `arga`)
- Setelah login: dashboard, order, deposit ByFast, kredit user, settings, audit

## Alur deposit

1. User daftar/login di toko → Top up QRIS ByFast
2. Admin cek **Deposit** (ByFast paid)
3. Admin **User** → pilih akun → Kredit manual
4. Isi saldo **Nokos** (provider) terpisah agar order nomor jalan
