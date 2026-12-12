"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

function Icon({ name }: { name: string }) {
  const p = {
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  const icons: Record<string, React.ReactNode> = {
    dash: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" {...p} />
        <rect x="14" y="3" width="7" height="7" rx="1.5" {...p} />
        <rect x="3" y="14" width="7" height="7" rx="1.5" {...p} />
        <rect x="14" y="14" width="7" height="7" rx="1.5" {...p} />
      </>
    ),
    box: (
      <>
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" {...p} />
        <path d="M3.3 7L12 12l8.7-5" {...p} />
        <path d="M12 22V12" {...p} />
      </>
    ),
    card: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="2" {...p} />
        <path d="M2 10h20" {...p} />
      </>
    ),
    users: (
      <>
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" {...p} />
        <circle cx="9" cy="7" r="4" {...p} />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" {...p} />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" {...p} />
      </>
    ),
    redis: (
      <>
        <ellipse cx="12" cy="5" rx="9" ry="3" {...p} />
        <path d="M3 5v6c0 1.7 4 3 9 3s9-1.3 9-3V5" {...p} />
        <path d="M3 11v6c0 1.7 4 3 9 3s9-1.3 9-3v-6" {...p} />
      </>
    ),
    tag: (
      <>
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" {...p} />
        <line x1="7" y1="7" x2="7.01" y2="7" {...p} />
      </>
    ),
    gear: (
      <>
        <circle cx="12" cy="12" r="3" {...p} />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" {...p} />
      </>
    ),
    audit: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" {...p} />
        <path d="M14 2v6h6" {...p} />
        <path d="M16 13H8" {...p} />
        <path d="M16 17H8" {...p} />
        <path d="M10 9H8" {...p} />
      </>
    ),
    status: (
      <>
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" {...p} />
      </>
    ),
    bell: (
      <>
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" {...p} />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" {...p} />
      </>
    ),
  };
  return (
    <svg className="ac-i" viewBox="0 0 24 24" aria-hidden="true">
      {icons[name] || icons.dash}
    </svg>
  );
}

const NAV = [
  { href: "/nkr-x7f3k9m2", label: "Dashboard", icon: "dash" },
  { href: "/nkr-x7f3k9m2/orders", label: "Order", icon: "box" },
  { href: "/nkr-x7f3k9m2/deposits", label: "Deposit", icon: "card" },
  { href: "/nkr-x7f3k9m2/users", label: "User", icon: "users" },
  { href: "/nkr-x7f3k9m2/notifications", label: "Notifikasi", icon: "bell" },
  { href: "/nkr-x7f3k9m2/redis", label: "Redis Live", icon: "redis" },
  { href: "/nkr-x7f3k9m2/status", label: "Status", icon: "status" },
  { href: "/nkr-x7f3k9m2/pricing", label: "Harga", icon: "tag" },
  { href: "/nkr-x7f3k9m2/settings", label: "Pengaturan", icon: "gear" },
  { href: "/nkr-x7f3k9m2/audit", label: "Audit log", icon: "audit" },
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
    router.replace("/nkr-x7f3k9m2/login");
    router.refresh();
  }

  return (
    <div className={`ac-shell ${collapsed ? "collapsed" : ""}`}>
      <aside className="ac-sidebar">
        <div className="ac-brand">
          <div className="ac-brand-mark" aria-hidden="true" />
          {!collapsed && <span>NokStore</span>}
        </div>
        <nav className="ac-nav" aria-label="Menu admin">
          {NAV.map((n) => {
            const active =
              path === n.href || (n.href !== "/nkr-x7f3k9m2" && path.startsWith(n.href));
            return (
              <Link
                key={n.href}
                href={n.href}
                className={active ? "active" : ""}
                title={n.label}
              >
                <Icon name={n.icon} />
                {!collapsed && <span className="ac-nav-label">{n.label}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="ac-sidebar-foot">
          <button
            type="button"
            className="ac-btn ac-btn-ghost ac-btn-sm"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "Perluas menu" : "Sembunyikan menu"}
          >
            {collapsed ? "»" : "« Menu"}
          </button>
          <button
            type="button"
            className="ac-btn ac-btn-ghost ac-btn-sm"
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
          <div className="ac-row">
            <Link className="ac-btn ac-btn-ghost ac-btn-sm" href="/nkr-x7f3k9m2/notifications">
              <Icon name="bell" /> Kirim notif
            </Link>
            <a
              className="ac-btn ac-btn-ghost ac-btn-sm"
              href="/"
              target="_blank"
              rel="noreferrer"
            >
              Lihat toko ↗
            </a>
          </div>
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
