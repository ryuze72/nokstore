/**
 * Akun khusus mode maintenance — bisa login & lihat progress
 * meski toko sedang maintenance. Kredensial bisa di-override via env.
 */
import * as users from "./user-store";

export function getMaintViewerUsername(): string {
  return String(process.env.MAINT_VIEWER_USER || "").trim().toLowerCase();
}

export function getMaintViewerPassword(): string {
  return String(process.env.MAINT_VIEWER_PASS || "");
}

export function isMaintViewerUsername(username?: string | null): boolean {
  const expected = getMaintViewerUsername();
  if (!username || !expected) return false;
  return String(username).trim().toLowerCase() === expected;
}

/** Pastikan akun viewer ada (idempotent). */
export async function ensureMaintViewerUser(): Promise<void> {
  const name = getMaintViewerUsername();
  const pw = getMaintViewerPassword();
  if (!name || name.length < 3 || !pw) return;

  try {
    const existing = await users.getUserPublic(name);
    if (existing) {
      // pastikan password cocok / update kalau beda (opsional via login path)
      return;
    }
    const r = await users.register(name, pw);
    if (!r.success && !String(r.error || "").includes("sudah")) {
      console.warn("[maint-viewer] register:", r.error);
    }
  } catch (e) {
    console.warn("[maint-viewer] ensure failed", e);
  }
}

export function withMaintBypassFlag<T extends { username?: string; role?: string }>(
  user: T
): T & { maintBypass: boolean } {
  const bypass = isMaintViewerUsername(user.username) || user.role === "maint_viewer";
  return { ...user, maintBypass: bypass };
}
