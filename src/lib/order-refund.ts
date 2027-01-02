/**
 * Unified, idempotent order refund helper used by:
 * - User manual cancel (`cancel` / `cancelActivation`)
 * - Automatic refund when `getStatus` receives EXPIRED / CANCEL from supplier
 * - Admin manual refund (`/api/admin/orders`)
 *
 * Uses one canonical Redis NX key (`order_refund:order:{activationId}`) so an order
 * can NEVER be double-refunded across concurrent clicks, auto-expire, or admin action.
 */
import { creditUser, getUserPublic } from "./user-store";
import {
  isOtpReceived,
  updateOrderByActivation,
  type StoreOrder,
} from "./orders";
import { restoreFreeNokosCredit } from "./event-free-nokos";
import { logLedger, logOrder } from "./riwayat-log";

export async function refundOrderOnce(
  order: StoreOrder,
  opts: {
    nextStatus: "CANCEL" | "EXPIRED" | "REFUNDED";
    actor?: string;
    adminId?: string;
  }
): Promise<{
  refunded: number;
  freeRestored: boolean;
  already: boolean;
  balance?: number;
}> {
  const actId = String(order.activationId || order.id || "").trim();
  if (!actId || !order.userId) {
    return { refunded: 0, freeRestored: false, already: false };
  }
  if (isOtpReceived(order)) {
    return { refunded: 0, freeRestored: false, already: true };
  }

  let refunded = 0;
  let freeRestored = false;
  let already = false;
  let balance: number | undefined;

  if (order.freeEvent && Number(order.price || 0) <= 0) {
    freeRestored = await restoreFreeNokosCredit(order.userId, actId);
    already = !freeRestored;
    const u = await getUserPublic(order.userId);
    balance = u?.balance;
  } else {
    const amt = Math.max(0, Math.round(Number(order.price || 0)));
    if (amt > 0) {
      const cr = await creditUser(
        order.userId,
        amt,
        "order_refund",
        `order:${actId}`,
        opts.adminId
      );
      if (cr.success) {
        already = Boolean(cr.already);
        refunded = cr.already ? 0 : amt;
        balance = cr.balance;
        if (!cr.already) {
          try {
            await logLedger({
              userId: order.userId,
              username: order.username,
              type: "credit",
              amount: amt,
              balanceAfter: cr.balance,
              reason: opts.actor ? `refund_${opts.actor}` : "order_refund",
              ref: actId,
            });
          } catch {
            /* ignore */
          }
        }
      }
    } else {
      const u = await getUserPublic(order.userId);
      balance = u?.balance;
    }
  }

  try {
    await updateOrderByActivation(actId, {
      status: opts.nextStatus,
      refunded: true,
    });
  } catch (e) {
    console.error("[refundOrderOnce] update order", e);
  }

  if (!already && (refunded > 0 || freeRestored)) {
    try {
      await logOrder({
        userId: order.userId,
        username: order.username,
        action: opts.nextStatus === "CANCEL" ? "cancel" : "refund",
        orderId: order.id,
        activationId: actId,
        phone: order.phone,
        service: order.service,
        price: refunded,
        status: opts.nextStatus,
      });
    } catch {
      /* ignore */
    }
  }

  return { refunded, freeRestored, already, balance };
}
