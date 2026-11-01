# Nokstore MVP

Marketplace jual-beli nomor virtual (nokos) sesuai PRD.

## Fitur MVP

- Auth daftar/login (JWT sederhana)
- Dompet + top-up simulasi + ledger
- Katalog & harga jual (markup dari harga provider)
- Order nomor via Nokos Pusat (server-side key)
- Poll OTP, cancel, finish, auto-refund timeout/gagal
- Batas order aktif
- UI mobile-first tema putih

## Deploy Vercel

Environment variables:

- `NOKOS_API_KEY` (wajib) — key Nokos Pusat
- `APP_SECRET` — rahasia JWT (ganti di production)
- `MARKUP_PCT` — default `25`
- `MAX_ACTIVE_ORDERS` — default `3`
- `ORDER_TIMEOUT_MS` — default `1200000` (20 menit)

## Batasan MVP (penting)

- Penyimpanan user/order/ledger **in-memory** (hilang saat cold start / instance baru).
  Production: pindah ke Firestore/Postgres.
- Top-up **simulasi** (belum payment gateway).
- Admin panel masih ringkas.

## Akun admin

Daftar dengan email berakhiran `@admin.local` untuk role admin.

## Alur uji

1. Daftar → dapat bonus Rp 5.000
2. Top-up demo di menu Dompet
3. Katalog → pilih layanan → cek harga → beli
4. Menu Order → cek OTP
