# Liquid Glass Upgrade

Stack yang dipakai sesuai rekomendasi:

- React + TypeScript
- CSS Advanced (material system, specular, noise)
- Three.js + GLSL (refraksi real-time)
- Framer Motion (spring motion)

## File yang sudah ada

- `public/liquid-glass-react.html` → demo self-contained (langsung buka di browser)
- `src/liquid/` → komponen React + TS siap dipakai

## Cara lanjut full rewrite

1. Install deps: `npm i react react-dom three framer-motion @types/three`
2. Import `GlassCard` dan `WebGLRefraction` di halaman utama
3. Ganti layer glass yang lama dengan komponen baru

Enhanced vanilla version (fixed backdrop-filter + SVG noise + WebGL) ada di local, siap di-push sebagai `public/index-liquid.html` kalau lu mau replace index sekarang.
