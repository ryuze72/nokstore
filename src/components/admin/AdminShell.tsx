"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: "📊" },
  { href: "/admin/orders", label: "Order", icon: "📦" },
  { href: "/admin/deposits", label: "Deposit", icon: "💳" },
  { href: "/admin/users", label: "User", icon: "👥" },
  { href: "/admin/redis", label: "Redis Live", icon: "🔴" },
  { href: "/admin/pricing", label: "Harga", icon: "🏷️" },
  { href: "/admin/settings", label: "Pengaturan", icon: "⚙️" },
  { href: "/admin/audit", label: "Audit log", icon: "🧾" },
];

export function AdminShell({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [toast, setToast] = useState("");

  async function logout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <div className={`ac-shell ${collapsed ? "collapsed" : ""}`}>
      <aside className="ac-sidebar">
        <div className="ac-brand">
          <div className="ac-brand-mark">N</div>
          {!collapsed && <span>NokStore</span>}
        </div>
        <nav className="ac-nav">
          {NAV.map((n) => {
            const active =
              path === n.href || (n.href !== "/admin" && path.startsWith(n.href));
            return (
              <Link key={n.href} href={n.href} className={active ? "active" : ""}>
                <span>{n.icon}</span>
                {!collapsed && n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ac-sidebar-foot">
          <button
            type="button"
            className="ac-btn ac-btn-ghost ac-btn-sm"
            onClick={() => setCollapsed((c) => !c)}
          >
            {collapsed ? "»" : "« Sembunyi"}
          </button>
          <button
            type="button"
            className="ac-btn ac-btn-ghost ac-btn-sm"
            style={{ marginLeft: 6 }}
            onClick={logout}
          >
            Keluar
          </button>
        </div>
      </aside>
      <main className="ac-main">
        <div className="ac-top">
          <div>
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <a
            className="ac-btn ac-btn-ghost ac-btn-sm"
            href="/"
            target="_blank"
            rel="noreferrer"
          >
            Lihat toko ↗
          </a>
        </div>
        {children}
      </main>
      {toast && <div className="ac-toast">{toast}</div>}
    </div>
  );
}

export function useAdminToast() {
  const [toast, setToast] = useState("");
  const show = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };
  return { toast, show, Toast: toast ? <div className="ac-toast">{toast}</div> : null };
}
