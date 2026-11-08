# API NokStore

Semua endpoint HTTP ada di folder ini (`src/app/api`).  
**Jangan pindahkan path** — URL publik mengikuti struktur folder Next.js App Router.

```
src/app/api/
├── auth/                 →  POST /api/auth
│   └── route.ts             login | register | logout | me (user toko)
├── nokos/                →  POST /api/nokos
│   └── route.ts             getServices, getPrices, getNumber, getStatus, cancel,
│                            createDeposit, checkDeposit, getBalance, …
├── settings/             →  GET/POST /api/settings
│   └── route.ts             pengaturan toko (public/read)
├── qris-image/           →  GET /api/qris-image
│   └── route.ts             proxy/gambar QRIS
├── webhook/              →  POST /api/webhook/…
│   └── …                    callback payment gateway
├── firebase-ping/        →  GET /api/firebase-ping
│   └── route.ts             health-check lama (opsional)
├── ui/                   →  GET /api/ui
│   └── route.ts             redirect ke /index.html (UI static)
└── admin/                →  /api/admin/*  (dilindungi middleware)
    ├── auth/
    │   ├── login/        →  POST /api/admin/auth/login
    │   └── logout/       →  POST /api/admin/auth/logout
    ├── dashboard/        →  GET  /api/admin/dashboard
    ├── orders/           →  GET  /api/admin/orders
    ├── deposits/         →  GET  /api/admin/deposits
    ├── users/            →  GET/POST /api/admin/users…
    ├── redis/            →  GET  /api/admin/redis
    ├── audit/            →  GET  /api/admin/audit
    └── firebase-status/  →  GET  /api/admin/firebase-status
```

## Logika bisnis (bukan route)

Implementasi ada di `src/lib/` — route hanya memanggil fungsi di sana:

| File lib | Dipakai untuk |
|----------|----------------|
| `user-store.ts` | akun user, saldo, session token |
| `nokos.ts` | supplier nomor/OTP |
| `byfast.ts` | QRIS / payment |
| `deposits.ts` | catat deposit |
| `wallet.ts` | kredit/debit saldo atomik |
| `admin-auth.ts` / `admin-session.ts` | login admin |
| `settings.ts` | markup, min deposit, maintenance |
| `redis.ts` | Upstash Redis |
| `audit.ts` | log aksi admin |

## Aturan

1. **URL API jangan diubah** tanpa update `public/store.js` / admin UI.
2. Route `admin/*` dilindungi `src/middleware.ts` (kecuali `auth/login`).
3. Secret hanya lewat env (`NOKOS_API_KEY`, `BYFAST_*`, `ADMIN_*`, Redis, dll).
