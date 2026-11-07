import { redirect } from "next/navigation";

/**
 * Tampilan toko: public/index.html + public/store.js (sementara).
 * Target: 1 file HTML penuh di src/views (bukan public) diload lewat /api/ui.
 */
export default function Home() {
  redirect("/index.html");
}
