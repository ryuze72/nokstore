import { redirect } from "next/navigation";

/** Homepage → full storefront HTML */
export default function Home() {
  redirect("/api/ui");
}
