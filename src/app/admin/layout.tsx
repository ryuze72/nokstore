import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: "Admin — NokStore",
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
