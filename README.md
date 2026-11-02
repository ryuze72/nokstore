# NokStore

Storefront nomor virtual & OTP powered by **Nokos.co.id** API.

## Fitur

- Katalog service & negara (real-time dari API)
- Dual server (Server Plus `s2` / Server Express `s1`)
- Order nomor → polling OTP otomatis
- Cancel + auto refund
- Top up saldo via QRIS
- API key **hanya di server** (tidak bocor ke client)

## Setup

1. Clone repo
2. Copy env:

```bash
cp .env.example .env.local
```

3. Isi API key di `.env.local`:

```
NOKOS_API_KEY=your_key_here
```

4. Install & run:

```bash
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000)

## Deploy (Vercel)

1. Push ke GitHub
2. Import project di Vercel
3. Set Environment Variable:
   - `NOKOS_API_KEY` = API key kamu (scope full)
4. Deploy

## API Proxy

Semua request ke Nokos lewat `/api/nokos` (POST JSON):

```json
{ "action": "getBalance" }
{ "action": "getNumber", "service": "wa", "country": 6, "server": "s2" }
{ "action": "getStatus", "id": 12345 }
{ "action": "createDeposit", "amount": 50000 }
```

Key tidak pernah dikirim ke browser.

## Struktur

```
src/
  app/
    api/nokos/route.ts   ← proxy ke nokos.co.id
    page.tsx             ← UI storefront
    layout.tsx
    globals.css
  lib/
    nokos.ts             ← client library (server only)
```

## Catatan

- Jangan commit file `.env` / `.env.local`
- Rate limit Nokos: ~60 req/menit (read), cooldown 3 detik antar `getNumber`
- Minimal deposit Rp 10.000
