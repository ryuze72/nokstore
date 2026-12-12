# Liquid Glass Full Rewrite (In Progress)

Stack yang dipakai:

- **React 19 + TypeScript** (Next.js App Router)
- **CSS Advanced** (material system, directional specular, layered edges)
- **Three.js + GLSL** (real-time refraction & distortion)
- **Framer Motion** (spring / liquid motion)

## Yang sudah di-push

| Path | Deskripsi |
|------|-----------|
| `public/liquid-glass-react.html` | Demo self-contained (buka langsung di browser) |
| `src/liquid/GlassCard.tsx` | Komponen glass card + specular + spring |
| `src/liquid/WebGLRefraction.tsx` | Layer Three.js + GLSL refraksi |
| `src/liquid/glass.css` | CSS material system |
| `src/app/liquid/page.tsx` | Halaman Next.js `/liquid` |
| `package.json` | Sudah include `three`, `framer-motion`, `@types/three` |

## Cara jalanin

```bash
npm install
npm run dev
```

Buka: `http://localhost:3000/liquid`

## Next steps (full rewrite)

1. Pindahkan logic OTP / beli / riwayat dari `public/index.html` ke komponen React
2. Ganti semua glass surface lama dengan `<GlassCard>`
3. Aktifkan WebGL refraction di background utama
4. Replace `public/index.html` dengan versi enhanced atau route Next.js

Enhanced vanilla Liquid Glass (fixed backdrop-filter + SVG noise + Three.js layer) siap di-push sebagai `public/index-liquid.html` kapan saja.
