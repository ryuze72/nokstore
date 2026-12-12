import { NextRequest, NextResponse } from "next/server";
import * as users from "@/lib/user-store";
import {
  attachReferral,
  resolveReferrer,
  assignOwnReferralCode,
  getOrCreateReferralCode,
} from "@/lib/referral";
import {
  getAdminUsername,
  loginAdmin,
} from "@/lib/admin-auth";
import { logAuth } from "@/lib/riwayat-log";
import {
  ensureMaintViewerUser,
  isMaintViewerUsername,
  withMaintBypassFlag,
} from "@/lib/maint-viewer";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    try {
      await ensureMaintViewerUser();
    } catch {
      /* ignore */
    }

    const body = (await req.json()) as {
      action?: string;
      username?: string;
      password?: string;
      token?: string;
      referral?: string;
      referralCode?: string;
      ref?: string;
      phone?: string;
      whatsapp?: string;
    };
    const { action } = body;

    if (action === "register") {
      const name = String(body.username || "").trim().toLowerCase();
      if (name === getAdminUsername()) {
        return NextResponse.json(
          { success: false, error: "Username tidak tersedia" },
          { status: 400 }
        );
      }
      if (isMaintViewerUsername(name)) {
        return NextResponse.json(
          { success: false, error: "Username tidak tersedia" },
          { status: 400 }
        );
      }

      const refCode = String(
        body.referral || body.referralCode || body.ref || ""
      ).trim();

      if (refCode) {
        const ref = await resolveReferrer(refCode);
        if (!ref) {
          return NextResponse.json(
            { success: false, error: "Kode referral tidak ditemukan" },
            { status: 400 }
          );
        }
      }

      const r = await users.register(
        String(body.username || ""),
        String(body.password || "")
      );
      if (!r.success) {
        try {
          await logAuth({ username: name, action: "register", ok: false, error: r.error });
        } catch { /* ignore */ }
        return NextResponse.json(r, { status: 400 });
      }

      const waRaw = String(body.whatsapp || body.phone || "").trim();
      if (waRaw) {
        try {
          await users.updateUserWhatsApp(r.user.id, waRaw);
        } catch { /* ignore */ }
      }

      const ownCode = await assignOwnReferralCode(r.user.id);

      let referrer: string | undefined;
      if (refCode) {
        const att = await attachReferral(r.user.id, refCode);
        if (att.ok) referrer = att.referrer;
      }

      try {
        await logAuth({ userId: r.user.id, username: r.user.username, action: "register", ok: true });
      } catch { /* ignore */ }

      const fresh = await users.getUserPublic(r.user.id);

      return NextResponse.json({
        ...r,
        user: withMaintBypassFlag({ ...(fresh || r.user), referralCode: ownCode }),
        referrer,
        referralCode: ownCode,
      });
    }

    if (action === "login") {
      const username = String(body.username || "").trim();
      const password = String(body.password || "");

      // faceid / faceid -> scan Face ID dulu, lalu masuk admin tanpa password admin
      if (username.toLowerCase() === "faceid" && password === "faceid") {
        return NextResponse.json({
          success: true,
          needFaceId: true,
          mode: "faceid_direct",
          message: "Scan Face ID untuk masuk admin",
          token: "pending-faceid",
          user: {
            id: "faceid",
            username: "faceid",
            balance: 0,
            role: "admin",
            status: "ACTIVE",
            maintBypass: true,
          },
        });
      }

      if (username.toLowerCase() === getAdminUsername() || username.toLowerCase() === "arga") {
        const ip =
          req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          req.headers.get("x-real-ip") ||
          "unknown";
        const admin = await loginAdmin(username, password, ip);
        if (!admin.success) {
          try {
            await logAuth({ username, action: "login", ok: false, error: admin.error });
          } catch { /* ignore */ }
          return NextResponse.json(
            { success: false, error: admin.error || "Username atau password salah" },
            { status: 401 }
          );
        }
        try {
          await logAuth({ userId: "admin", username: getAdminUsername(), action: "login", ok: true });
          const ua = req.headers.get("user-agent") || "";
          const { writeAudit } = await import("@/lib/audit");
          await writeAudit({ actor: username, action: "admin.login.password", ip, userAgent: ua });
        } catch { /* ignore */ }
        return NextResponse.json({
          success: true,
          isAdmin: true,
          needFaceId: true,
          mode: "admin_2fa",
          redirect: "/x7f3k9m2-console.html",
          token: admin.token || "admin",
          user: {
            id: "admin",
            username: getAdminUsername(),
            balance: 0,
            role: "admin",
            status: "ACTIVE",
            maintBypass: true,
          },
        });
      }

      const r = await users.login(username, password);
      if (!r.success) {
        try {
          await logAuth({ username, action: "login", ok: false, error: r.error });
        } catch { /* ignore */ }
        return NextResponse.json(r, { status: 401 });
      }
      try {
        await logAuth({ userId: r.user.id, username: r.user.username, action: "login", ok: true });
      } catch { /* ignore */ }
      const ownCode = await getOrCreateReferralCode(r.user.id);
      const user = withMaintBypassFlag({ ...r.user, referralCode: ownCode });
      return NextResponse.json({
        ...r,
        referralCode: ownCode,
        user,
        maintBypass: user.maintBypass,
      });
    }

    if (action === "logout") {
      await users.logout(String(body.token || ""));
      return NextResponse.json({ success: true });
    }

    if (action === "me") {
      const token = String(body.token || req.headers.get("x-auth-token") || "");
      const user = await users.userFromToken(token);
      if (!user) {
        return NextResponse.json({ success: false, error: "Belum login" }, { status: 401 });
      }
      const ownCode = await getOrCreateReferralCode(user.id);
      const data = withMaintBypassFlag({
        ...user,
        referralCode: ownCode,
      });
      return NextResponse.json({
        success: true,
        data,
        maintBypass: data.maintBypass,
      });
    }

    if (action === "updatePhone" || action === "updateWhatsApp" || action === "setWhatsApp") {
      const token = String(body.token || req.headers.get("x-auth-token") || "");
      const user = await users.userFromToken(token);
      if (!user) {
        return NextResponse.json({ success: false, error: "Belum login" }, { status: 401 });
      }
      const wa = String(body.whatsapp || body.phone || "").trim();
      if (!wa) {
        return NextResponse.json({ success: false, error: "Nomor WhatsApp wajib" }, { status: 400 });
      }
      const r = await users.updateUserWhatsApp(user.id, wa);
      if (!r.success) {
        return NextResponse.json(r, { status: 400 });
      }
      return NextResponse.json({
        success: true,
        data: r.user,
        user: r.user,
        whatsapp: r.user?.whatsapp,
        phone: r.user?.phone,
      });
    }

    if (action === "checkReferral") {
      const code = String(body.referral || body.referralCode || body.ref || "");
      const ref = await resolveReferrer(code);
      if (!ref) {
        return NextResponse.json(
          { success: false, error: "Kode tidak ditemukan" },
          { status: 404 }
        );
      }
      return NextResponse.json({
        success: true,
        data: { code: ref.referralCode, valid: true },
      });
    }

    return NextResponse.json({ success: false, error: "action invalid" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
