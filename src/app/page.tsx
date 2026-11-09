import { redirect } from "next/navigation";

/** Homepage → static storefront loader */
export default function Home() {
  redirect("/index.html");
}
