import { redirect } from "next/navigation";

/**
 * Tampilan toko ada di public/store.html
 * (HTML + CSS inline + store.js)
 */
export default function Home() {
  redirect("/store.html");
}
