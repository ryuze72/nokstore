# Nokstore

Storefront sederhana untuk beli nomor virtual OTP menggunakan **Nokos Pusat API**.

## Fitur

- Input API Key (disimpan di localStorage browser)
- Cek saldo real-time
- Pilih layanan (fokus WhatsApp)
- Cek harga dari beberapa provider
- Beli nomor + polling OTP otomatis
- Batalkan / selesaikan order

## Cara Pakai

1. Buka `index.html` (bisa pakai Live Server / GitHub Pages / Vercel)
2. Masukkan API Key Nokos Pusat kamu
3. Pilih layanan → Cek Harga → Beli Nomor
4. Tunggu OTP muncul

## Keamanan

API Key **tidak** di-hardcode. Setiap user memasukkan key sendiri. Jangan pernah commit API key ke repository.

## Tech

- Pure HTML + CSS + Vanilla JS
- Tema putih bersih
- Responsive

---

Powered by [Nokos Pusat](https://nokospusat.com)
