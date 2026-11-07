/**
 * Tampilan toko: public/index.html + public/store.js (sementara).
 * Target: 1 file HTML penuh di src/views (bukan public) diload lewat /api/ui.
 *
 * Jangan redirect ke /index.html — next.config sudah map /index.html → /
 * yang bikin ERR_TOO_MANY_REDIRECTS. Serve via rewrite di next.config.
 */
export default function Home() {
  return null;
}
