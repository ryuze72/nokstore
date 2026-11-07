import { redirect } from "next/navigation";

/** UI tunggal: public/index.html */
export default function Home() {
  redirect("/index.html");
}
