# Nokos Pusat (provider_1)

## Env Vercel (Settings → Environment Variables)

```
NOKOSPUSAT_API_KEY=nkp_live_...
NOKOS_SUPPLIER=pusat
```

Target: Production + Preview.

Lalu **Redeploy**.

## File terkait
- `src/lib/nokospusat.ts` — client REST API provider_1
- `src/lib/supplier.ts` — switch pusat vs nokos.co.id

Setelah env aktif, route toko harus memanggil `supplier*` (lihat commit integrasi route).
