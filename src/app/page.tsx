import { readFile } from "fs/promises";
import { join } from "path";

export const dynamic = "force-dynamic";

/**
 * UI tunggal: src/views/index.html (bukan public/)
 * HTML+CSS+JS toko + admin console dalam satu file.
 */
export default async function Home() {
  const file = join(process.cwd(), "src/views/index.html");
  const html = await readFile(file, "utf8");

  return (
    <iframe
      title="NokStore"
      srcDoc={html}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        border: 0,
        display: "block",
        background: "#0b1220",
      }}
    />
  );
}
