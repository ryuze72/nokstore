import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import { creditUser } from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";
import {
  listOrders,
  updateOrderByActivation,
  findOrderByActivation,
  isOtpReceived,
  statusLabel,
} from "@/lib/orders";
import { requireAdminRequest } from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const status = sp.get("status") || "";
  const q = (sp.get("q") || "").toLowerCase();

  try {
    let rows = await listOrders(200);

    let data = rows.map((x) => {
      const label = statusLabel(x.status, x.otp);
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
        otp: x.otp,
        canRefund: !isOtpReceived(x) && String(x.status || "").toUpperCase() !== "REFUNDED",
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
        return rs === st;
      });
    }
    if (q) {
      data = data.filter(
        (r) =>
          String(r.phone || "").includes(q) ||
          String(r.service || "").toLowerCase().includes(q) ||
          String(r.username || "").toLowerCase().includes(q) ||
          String(r.activationId || "").includes(q)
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

    if (action === "cancel") {
      const id = String(body.id || "");
      const activationId = String(body.activationId || body.activation_id || id);
      const userId = String(body.userId || "");
      const price = Number(body.price || 0);

      const stored = await findOrderByActivation(activationId);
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

      // Cek live Nokos
      try {
        const live = await nokos.getStatus(activationId);
        const d = live && live.success ? live.data : null;
        const code = d && (d.code || (d as { otp?: string }).otp);
        if (code) {
          await updateOrderByActivation(activationId, {
            status: "OTP_SUCCESS",
            otp: String(code),
          });
          return NextResponse.json(
            {
              success: false,
              error: "OTP sudah masuk (Sukses OTP). Tidak bisa di-refund.",
              status: "OTP_SUCCESS",
            },
            { status: 400 }
          );
        }
      } catch {
        /* lanjut */
      }

      if (activationId) {
        try {
          await nokos.cancelActivation(activationId);
        } catch {
          /* continue */
        }
      }

      if (price > 0 && userId) {
        await creditUser(userId, price, "order_refund", id, "admin");
      }

      await updateOrderByActivation(activationId, { status: "REFUNDED" });

      await writeAudit({
        actor: "admin",
        action: "order.refund",
        target: id,
        after: { status: "REFUNDED" },
      });

      return NextResponse.json({ success: true });
    }

    if (action === "exportCsv") {
      const rows = await listOrders(1000);
      const header = "id,username,service,phone,price,status,statusLabel,createdAt\n";
      const lines = rows.map((r) =>
        [
          r.id,
          r.username || "",
          r.service || "",
          r.phone || "",
          r.price || 0,
          r.status || "",
          statusLabel(r.status, r.otp),
          r.createdAt || "",
        ].join(",")
      );
      return new NextResponse(header + lines.join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="orders.csv"',
        },
      });
    }

    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
