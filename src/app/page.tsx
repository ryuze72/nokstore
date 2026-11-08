import { redirect } from "next/navigation";

/** Homepage → static storefront (public/index.html) */
export default function Home() {
  redirect("/index.html");
}
