# Riwayat NokosReceh

Struktur log aktivitas toko.

| File | Isi |
|------|-----|
| `orders.json` | Order nomor / OTP |
| `purchases.json` | Pembelian |
| `topup.json` | Deposit / top up |
| `auth.json` | Daftar & login |
| `ledger.json` | Mutasi saldo |
| `events.json` | Semua event |

Data **live** dicatat otomatis ke Redis (`riwayat:*`).  
Baca: `GET /api/admin/riwayat`
