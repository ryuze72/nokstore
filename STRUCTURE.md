# Struktur folder NokStore

```
nokstore/
├── public/                      # UI static (toko)
│   ├── index.html               # Halaman toko (HTML+CSS)
│   └── store.js                 # Logika toko (login, beli, OTP, deposit)
│
├── src/
│   ├── app/
│   │   ├── api/                 # ★ SEMUA API HTTP (lihat api/README.md)
│   │   │   ├── auth/            # User login/register
│   │   │   ├── nokos/           # Order nomor, OTP, deposit QRIS
│   │   │   ├── admin/           # Console admin (protected)
│   │   │   ├── settings/
│   │   │   ├── webhook/
│   │   │   ├── qris-image/
│   │   │   └── ui/              # redirect → /index.html
│   │   ├── admin/               # Halaman Admin Console (React)
│   │   ├── layout.tsx
│   │   ├── page.tsx             # redirect → /index.html
│   │   └── globals.css
│   │
│   ├── lib/                     # Logika bisnis (dipanggil API)
│   │   ├── user-store.ts
│   │   ├── nokos.ts
│   │   ├── byfast.ts
│   │   ├── deposits.ts
│   │   ├── wallet.ts
│   │   ├── admin-auth.ts
│   │   ├── admin-session.ts
│   │   ├── settings.ts
│   │   ├── redis.ts
│   │   └── …
│   │
│   ├── components/admin/        # Komponen UI admin
│   └── middleware.ts            # Proteksi /admin & /api/admin
│
├── prisma/                      # Schema DB (opsional)
├── next.config.ts
├── vercel.json
└── package.json
```

## Alur singkat

1. User buka `/` → redirect `/index.html` → `store.js` panggil `/api/auth` + `/api/nokos`
2. Admin buka `/admin/login` → cookie → `/admin` + `/api/admin/*`
3. Deposit: `store.js` → `/api/nokos` (createDeposit/checkDeposit) → ByFast

## Catatan penting

- **Folder API = `src/app/api/`** (wajib di Next.js App Router).
- Memindah file route mengubah URL — update frontend dulu.
- Logika berat taruh di `src/lib/`, route hanya thin wrapper.
