# Liquid Glass — Ready

Stack:

- React 19 + TypeScript (Next.js)
- CSS Advanced (specular, layered glass, directional highlight)
- Three.js + GLSL (real-time refraction)
- Framer Motion (spring motion)

## Jalankan sekarang

```bash
npm install
npm run dev
```

Buka: **http://localhost:3000/liquid**

## Yang sudah jadi

- Top bar + status live
- Wallet card
- Search bar
- Bento services (WhatsApp, Telegram, Google, Shopee, dll)
- Tab Home / Beli
- Bottom navigation
- WebGL refraction layer di background
- Specular highlight yang ikut pointer
- Spring motion di semua glass

Demo self-contained juga ada di `public/liquid-glass-react.html` (buka langsung di browser tanpa install).

Full logic OTP / pembelian dari `public/index.html` masih bisa dipindah bertahap ke komponen React ini.
