# Nokstore

Storefront nomor virtual OTP memakai **Nokos Pusat API** (tema putih).

## Masalah umum: CORS

API Nokos Pusat **tidak dirancang** untuk dipanggil langsung dari browser.
Kalau dibuka sebagai file HTML biasa, biasanya muncul error CORS / layanan kosong.

### Solusi yang benar: Deploy ke Vercel

1. Push repo ini ke GitHub (sudah).
2. Import project di [vercel.com](https://vercel.com) → pilih repo `nokstore`.
3. Di **Settings → Environment Variables** tambahkan:
   - Name: `NOKOS_API_KEY`
   - Value: API key Nokos Pusat kamu (`nkp_live_...`)
4. Deploy.
5. Buka URL Vercel. Mode akan jadi **Vercel Proxy** (lebih stabil).

> API key di environment Vercel **tidak** terlihat di browser.

## Fitur

- Cek saldo
- Daftar layanan
- Cek harga multi-provider
- Beli nomor + polling OTP
- Batalkan / selesaikan order
- Proxy serverless (`/api/proxy/*`) anti-CORS

## Country code

Tergantung provider:
- `provider_1` / `provider_3` / `provider_4` → angka, contoh `6` (Indonesia)
- `provider_2` → slug, contoh `indonesia`
- `provider_5` → ISO, contoh `ID`

## Keamanan

- Jangan commit API key ke git
- Pakai Environment Variable di Vercel
- Key yang pernah bocor harus di-revoke di dashboard Nokos Pusat
