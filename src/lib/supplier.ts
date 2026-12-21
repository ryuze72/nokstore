/**
 * Pilih supplier nomor:
 * 1) SMSCode.gg jika SMSCODE_API_TOKEN ada
 * 2) Nokos Pusat jika key ada
 * 3) nokos.co.id
 */
import * as nokos from "./nokos";
import * as pusat from "./nokospusat";
import * as smscode from "./smscode";

export type SupplierKind = "smscode" | "pusat" | "coid";

export function activeSupplier(): SupplierKind {
  if (process.env.NOKOS_SUPPLIER === "coid") return "coid";
  if (process.env.NOKOS_SUPPLIER === "pusat") {
    return pusat.isConfigured() ? "pusat" : "coid";
  }
  if (process.env.NOKOS_SUPPLIER === "smscode" || smscode.isConfigured()) {
    return smscode.isConfigured() ? "smscode" : "coid";
  }
  if (pusat.isConfigured()) return "pusat";
  return "coid";
}

export function usePusat(): boolean {
  return activeSupplier() === "pusat";
}

export function useSmscode(): boolean {
  return activeSupplier() === "smscode";
}

export async function supplierBalance() {
  if (useSmscode()) {
    const r = await smscode.getBalance();
    return { ...r, supplier: "smscode" as const };
  }
  if (usePusat()) {
    const r = await pusat.getBalance();
    return { ...r, supplier: "pusat" as const };
  }
  const r = await nokos.getBalance();
  return { ...r, supplier: "coid" as const };
}

export async function supplierServices() {
  if (useSmscode()) {
    const r = await smscode.getServices();
    return { ...r, supplier: "smscode" as const };
  }
  if (usePusat()) {
    const r = await pusat.getServices();
    if (!r.success) return r;
    return {
      success: true as const,
      data: (r.data || []).map((s) => ({ code: s.id || s.code, name: s.name })),
      supplier: "pusat" as const,
    };
  }
  const r = await nokos.getServices();
  return { ...r, supplier: "coid" as const };
}

export async function supplierCountries() {
  if (useSmscode()) {
    const r = await smscode.getCountries();
    return { ...r, supplier: "smscode" as const };
  }
  if (usePusat()) {
    const svcs = await pusat.getServices();
    const wa =
      (svcs.data || []).find((s) => /whatsapp/i.test(s.name) || /wa/i.test(s.code)) ||
      (svcs.data || [])[0];
    if (!wa) {
      return {
        success: true as const,
        data: [{ id: 6, name: "Indonesia", prefix: "62" }],
        supplier: "pusat" as const,
      };
    }
    const r = await pusat.getCountries(wa.id);
    if (!r.success) return { ...r, supplier: "pusat" as const };
    return {
      success: true as const,
      data: (r.data || []).map((c) => ({
        id: c.id || Number(c.country_code) || 6,
        name: c.name,
        prefix: c.prefix || "",
      })),
      supplier: "pusat" as const,
    };
  }
  const r = await nokos.getCountries();
  return { ...r, supplier: "coid" as const };
}

export async function supplierPrices(
  service?: string,
  country?: number,
  _server?: "s1" | "s2"
) {
  if (useSmscode()) {
    const r = await smscode.getPrices(service, country);
    return { ...r, supplier: "smscode" as const };
  }
  if (usePusat()) {
    const serviceId = String(service || "");
    if (!serviceId) return { success: false, error: "service wajib" };
    const cheap = await pusat.getCheapestPrice(serviceId, country ?? 6);
    if (!cheap.success || !cheap.data) {
      return { success: false, error: cheap.error || "Tidak ada harga" };
    }
    return {
      success: true as const,
      data: {
        rows: [
          {
            countryId: country ?? 6,
            service: serviceId,
            costUsd: 0,
            count: cheap.data.count,
            costIdr: cheap.data.costIdr,
            priceIdr: cheap.data.priceIdr,
            provider_id: cheap.data.provider_id,
            quoted_price: cheap.data.quoted_price,
          },
        ],
        markup: 0,
        store_markup_pct: 0,
        usd_idr_rate: 0,
      },
      supplier: "pusat" as const,
    };
  }
  const r = await nokos.getPrices(service, country, _server);
  return { ...r, supplier: "coid" as const };
}

export async function supplierGetNumber(opts: {
  service: string;
  country?: number;
  operator?: string;
  server?: "s1" | "s2";
  idempotencyKey?: string;
  providerId?: string;
  quotedPrice?: number;
  estimatePrice?: number;
  catalogProductId?: number;
  maxPrice?: number;
}) {
  if (useSmscode()) {
    return smscode.getNumber({
      service: opts.service,
      country: opts.country,
      idempotencyKey: opts.idempotencyKey,
      estimatePrice: opts.estimatePrice || opts.quotedPrice,
      maxPrice: opts.maxPrice || opts.estimatePrice || opts.quotedPrice,
      catalogProductId: opts.catalogProductId,
      providerId: opts.providerId,
    });
  }
  if (usePusat()) {
    const order = await pusat.createOrder({
      serviceId: opts.service,
      countryCode: opts.country ?? 6,
      providerId: opts.providerId,
      quotedPrice: opts.quotedPrice,
      idempotencyKey: opts.idempotencyKey,
    });
    if (!order.success || !order.data) {
      return { success: false, error: order.error || "Gagal order Pusat" };
    }
    return {
      success: true as const,
      data: {
        activation_id: order.data.activation_id,
        phone: order.data.phone,
        price: order.data.cost_price,
        cost_price: order.data.cost_price,
        sell_price: order.data.sell_price,
        profit: order.data.sell_price - order.data.cost_price,
        expires_at: "",
        supplier: "pusat",
      },
    };
  }
  return nokos.getNumber(opts);
}

export async function supplierGetStatus(id: string | number) {
  if (useSmscode()) {
    return smscode.getStatus(id);
  }
  if (usePusat() || String(id).startsWith("order_") || String(id).startsWith("cm")) {
    if (pusat.isConfigured()) {
      const r = await pusat.getOrder(String(id));
      if (r.success && r.data) {
        return {
          success: true as const,
          data: {
            status: r.data.status,
            code: r.data.otp,
            otp: r.data.otp,
            sms: undefined as string | undefined,
            phone: r.data.phone,
          },
        };
      }
      if (!/^\d+$/.test(String(id))) {
        return { success: false, error: r.error || "Gagal status Pusat" };
      }
    }
  }
  return nokos.getStatus(id);
}

export async function supplierCancel(id: string | number) {
  if (useSmscode()) {
    return smscode.cancelActivation(id);
  }
  if (pusat.isConfigured() && !/^\d+$/.test(String(id))) {
    return pusat.cancelOrder(String(id));
  }
  if (usePusat() && pusat.isConfigured()) {
    const r = await pusat.cancelOrder(String(id));
    if (r.success) return r;
  }
  return nokos.cancelActivation(id);
}
