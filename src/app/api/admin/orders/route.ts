import { NextRequest, NextResponse } from "next/server";
import * as supplier from "@/lib/supplier";
import { writeAudit } from "@/lib/audit";
import {
  listOrders,
  updateOrderByActivation,
  findOrderByActivation,
  isOtpReceived,
  isOrderAlreadyRefundedOrCanceled,
  statusLabel,
} from "@/lib/orders";
import { refundOrderOnce } from "@/lib/order-refund";
import { requireAdminRequest } from "@/lib/admin-auth";

export const runtime = "nodejs";

const OTP_TTL = 20 * 60 * 1000;

type StatusData = {
  code?: string;
  otp?: string;
  sms_code?: string;
  phone?: string;
  status?: string;
};

function isExpiredOrder(o: { createdAt?: string; status?: string; otp?: string } | null): boolean {
  if (!o) return false;
  if (isOtpReceived(o)) return false;
  const st = String(o.status || "").toUpperCase();
  if (/EXPIRE|TIMEOUT|NO_CODE|WAKTU/.test(st)) return true;
  const created = new Date(o.createdAt || 0).getTime();
  return Number.isFinite(created) && created > 0 && Date.now() - created > OTP_TTL;
}

function escCsv(val: unknown): string {
  let s = String(val ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const status = sp.get("status") || "";
  const q = (sp.get("q") || "").toLowerCase();

  try {
    const rows = await listOrders(200);
    const now = Date.now();
    for (const x of rows) {
      const st = String(x.status || "").toUpperCase();
      const hasOtp = Boolean(x.otp && String(x.otp).trim());
      if (hasOtp || /OTP_SUCCESS|DONE|REFUND|CANCEL|EXPIRE|TIMEOUT|WAKTU/.test(st)) continue;
      const created = new Date(x.createdAt || 0).getTime();
      const expired = created > 0 && now - created > OTP_TTL;
      if (x.activationId && !expired) {
        try {
          const live = await supplier.supplierGetStatus(x.activationId, x.supplier);
          const d = (live && live.success ? live.data : null) as StatusData | null;
          const code = d && (d.code || d.otp || d.sms_code);
          if (code) {
            await updateOrderByActivation(x.activationId, {
              status: "OTP_SUCCESS",
              otp: String(code),
            });
            x.status = "OTP_SUCCESS";
            x.otp = String(code);
          } else if (
            d &&
            /EXPIRE|TIMEOUT|CANCEL|NO_CODE/.test(String(d.status || "").toUpperCase())
          ) {
            const nextSt = /CANCEL/.test(String(d.status || "").toUpperCase())
              ? "CANCEL"
              : "EXPIRED";
            await refundOrderOnce(x, { nextStatus: nextSt, actor: "admin_sync" });
            x.status = nextSt;
            x.refunded = true;
          }
        } catch {
          /* skip */
        }
      }
      if (expired && !hasOtp && !/OTP_SUCCESS|DONE/.test(st)) {
        try {
          await refundOrderOnce(x, { nextStatus: "EXPIRED", actor: "admin_sync_expired" });
        } catch {
          /* ignore */
        }
        x.status = "EXPIRED";
        x.refunded = true;
      }
    }

    let data = rows.map((x) => {
      const label = statusLabel(x.status, x.otp);
      const expired = isExpiredOrder(x);
      return {
        id: x.id,
        status: isOtpReceived(x) ? "OTP_SUCCESS" : x.status,
        statusLabel: label,
        phone: x.phone,
        service: x.service,
        serviceName: x.serviceName,
        activationId: x.activationId,
        username: x.username,
        price: x.price,
        userId: x.userId,
        createdAt: x.createdAt,
        expiresAt:
          x.expiresAt ||
          (x.createdAt ? new Date(new Date(x.createdAt).getTime() + OTP_TTL).toISOString() : null),
        otp: x.otp,
        canRefund: !isOtpReceived(x) && !expired && !isOrderAlreadyRefundedOrCanceled(x),
        user: x.username ? { username: x.username } : null,
      };
    });

    if (status) {
      const st = status.toUpperCase();
      data = data.filter((r) => {
        const rs = String(r.status || "").toUpperCase();
        if (st === "OTP_SUCCESS" || st === "SUKSES" || st === "DONE") {
          return rs === "OTP_SUCCESS" || rs === "DONE" || r.statusLabel === "Sukses OTP";
        }
        if (st === "WAIT" || st === "PENDING") {
          return /WAIT|PENDING/i.test(rs) && !r.otp;
        }
        if (st === "REFUND") return /REFUND/i.test(rs);
        return rs === st;
      });
    }
    if (q) {
      data = data.filter(
        (r) =>
          String(r.phone || "").includes(q) ||
          String(r.service || "").toLowerCase().includes(q) ||
          String(r.username || "").toLowerCase().includes(q) ||
          String(r.activationId || "").includes(q) ||
          String(r.otp || "").includes(q)
      );
    }

    return NextResponse.json({
      success: true,
      data,
      total: data.length,
      source: "redis",
    });
  } catch (e) {
    console.error("[admin.orders]", e);
    return NextResponse.json({
      success: true,
      data: [],
      total: 0,
      note: "Gagal baca orders: " + (e instanceof Error ? e.message : "error"),
    });
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "cancel" || action === "refund") {
      const id = String(body.id || "");
      const activationId = String(body.activationId || body.activation_id || id);

      const stored = await findOrderByActivation(activationId);
      if (!stored) {
        return NextResponse.json(
          { success: false, error: "Order tidak ditemukan" },
          { status: 404 }
        );
      }

      if (isOtpReceived(stored)) {
        return NextResponse.json(
          {
            success: false,
            error: "OTP sudah masuk (Sukses OTP). Tidak bisa di-refund.",
            status: "OTP_SUCCESS",
          },
          { status: 400 }
        );
      }

      if (isOrderAlreadyRefundedOrCanceled(stored)) {
        return NextResponse.json(
          {
            success: false,
            error: "Order sudah dibatalkan/di-refund sebelumnya.",
            already: true,
          },
          { status: 400 }
        );
      }

      try {
        const live = await supplier.supplierGetStatus(
          stored.activationId || activationId,
          stored.supplier
        );
        const d = (live && live.success ? live.data : null) as StatusData | null;
        const code = d && (d.code || d.otp || d.sms_code);
        if (code) {
          await updateOrderByActivation(stored.activationId || activationId, {
            status: "OTP_SUCCESS",
            otp: String(code),
          });
          return NextResponse.json(
            {
              success: false,
              error: "OTP sudah masuk (Sukses OTP). Tidak bisa di-refund.",
              status: "OTP_SUCCESS",
              otp: String(code),
            },
            { status: 400 }
          );
        }
      } catch {
        /* lanjut */
      }

      if (stored.activationId || activationId) {
        try {
          await supplier.supplierCancel(stored.activationId || activationId, stored.supplier);
        } catch {
          /* lanjutkan refund idempotent */
        }
      }

      const ref = await refundOrderOnce(stored, {
        nextStatus: "REFUNDED",
        actor: "admin",
        adminId: "admin",
      });

      await writeAudit({
        actor: "admin",
        action: "order.refund",
        target: id || activationId,
        after: {
          status: "REFUNDED",
          price: ref.refunded,
          freeRestored: ref.freeRestored,
          already: ref.already,
          userId: stored.userId,
        },
      });

      return NextResponse.json({
        success: true,
        refunded: ref.refunded,
        freeRestored: ref.freeRestored,
        already: ref.already,
        userId: stored.userId,
      });
    }

    if (action === "checkStatus" || action === "checkOtp") {
      const activationId = String(
        body.activationId || body.activation_id || body.id || ""
      );
      if (!activationId) {
        return NextResponse.json(
          { success: false, error: "activationId wajib" },
          { status: 400 }
        );
      }

      const stored = await findOrderByActivation(activationId);
      const live = await supplier.supplierGetStatus(
        stored?.activationId || activationId,
        stored?.supplier
      );
      if (!live.success) {
        const errMsg =
          typeof (live as { error?: unknown }).error === "string"
            ? String((live as { error?: string }).error)
            : "Gagal cek status supplier";
        return NextResponse.json({ success: false, error: errMsg });
      }

      const d = (live.data || {}) as StatusData;
      const code = d.code || d.otp || d.sms_code;
      if (code) {
        await updateOrderByActivation(stored?.activationId || activationId, {
          status: "OTP_SUCCESS",
          otp: String(code),
        });
        await writeAudit({
          actor: "admin",
          action: "order.otp_live",
          target: activationId,
          after: { otp: String(code) },
        });
        return NextResponse.json({
          success: true,
          data: {
            status: "OTP_SUCCESS",
            otp: String(code),
            phone: d.phone,
          },
        });
      }

      return NextResponse.json({
        success: true,
        data: {
          status: d.status || "WAIT_CODE",
          otp: null,
          raw: d,
        },
      });
    }

    if (action === "markOtp" || action === "setOtp") {
      const activationId = String(
        body.activationId || body.activation_id || body.id || ""
      );
      const otp = String(body.otp || body.code || "").trim();
      if (!activationId) {
        return NextResponse.json(
          { success: false, error: "activationId wajib" },
          { status: 400 }
        );
      }
      if (!otp || otp.length < 3) {
        return NextResponse.json(
          { success: false, error: "Kode OTP wajib (min 3 karakter)" },
          { status: 400 }
        );
      }

      await updateOrderByActivation(activationId, {
        status: "OTP_SUCCESS",
        otp,
      });
      await writeAudit({
        actor: "admin",
        action: "order.mark_otp",
        target: activationId,
        after: { otp },
      });

      return NextResponse.json({
        success: true,
        data: { status: "OTP_SUCCESS", otp },
      });
    }

    if (action === "exportCsv") {
      const rows = await listOrders(1000);
      const header =
        "id,username,service,phone,price,status,statusLabel,otp,createdAt\n";
      const lines = rows.map((r) =>
        [
          r.id,
          r.username || "",
          r.service || "",
          r.phone || "",
          r.price || 0,
          r.status || "",
          statusLabel(r.status, r.otp),
          r.otp || "",
          r.createdAt || "",
        ]
          .map(escCsv)
          .join(",")
      );
      return new NextResponse(header + lines.join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="orders.csv"',
        },
      });
    }

    return NextResponse.json(
      { success: false, error: "action tidak dikenal" },
      { status: 400 }
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
