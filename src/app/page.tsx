/** UI tunggal di src/views (bukan public/) — diload lewat /api/ui */
export default function Home() {
  return (
    <iframe
      title="NokStore"
      src="/api/ui"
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
