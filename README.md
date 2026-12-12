# Nokstore

Nokos storefront powered by Nokos Pusat API.

## Liquid Glass (React + Three.js + Framer Motion)

Full rewrite stack sedang dibangun:

- Demo self-contained: [public/liquid-glass-react.html](https://github.com/ryuze72/nokstore/blob/main/public/liquid-glass-react.html)
- Next.js route: `/liquid` → `src/app/liquid/page.tsx`
- Komponen: `src/liquid/GlassCard.tsx` + `WebGLRefraction.tsx`

### Jalankan

```bash
npm install
npm run dev
```

Buka `http://localhost:3000/liquid`

Lihat detail di [LIQUID_GLASS.md](./LIQUID_GLASS.md).

Main SPA tetap di `public/index.html`.
