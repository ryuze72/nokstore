/**
 * Supplier router — SMSCode.gg primary, Pusat/Nokos fallback
 */
import * as smscode from "./smscode";
import * as pusat from "./pusat-otp";
import * as nokos from "./nokos";

function useSmscode() {
  return smscode.isConfigured();
}
function usePusat() {
  return !!(process.env.PUSAT_OTP_API_KEY || process.env.PUSAT_API_KEY);
}

export async function supplierServices() {
  if (useSmscode()) {
    const r = await smscode.getServices();
    return { ...r, supplier: "smscode" as const };
  }
  if (usePusat()) {
    const r = await pusat.getServices();
    return { ...r, supplier: "pusat" as const };
  }
  return nokos.getServices();
}

export async function supplierCountries() {
  if (useSmscode()) {
    const r = await smscode.getCountries();
    return { ...r, supplier: "smscode" as const };
  }
  if (usePusat()) {
    const r = await pusat.getCountries();
    return { ...r, supplier: "pusat" as const };
  }
  return nokos.getCountries();
}

export async function supplierPrices(
  service?: string,
  country?: number,
  server?: "s1" | "s2"
) {
  if (useSmscode()) {
    const r = await smscode.getPrices(service, country, undefined, server);
    return { ...r, supplier: "smscode" as const };
  }
  if (usePusat()) {
    const r = await pusat.getPrices(service, country);
    return { ...r, supplier: "pusat" as const };
  }
  return nokos.getPrices(service, country);
}

export async function supplierGetNumber(opts: {
  service: string;
  country?: number;
  operator?: string;
  server?: "s1" | "s2" | "s3";
  idempotencyKey?: string;
  providerId?: string;
  quotedPrice?: number;
  estimatePrice?: number;
  catalogProductId?: number;
  productId?: number;
  maxPrice?: number;
}) {
  if (useSmscode()) {
    return smscode.getNumber({
      service: opts.service,
      country: opts.country ?? 7,
      idempotencyKey: opts.idempotencyKey,
      estimatePrice: opts.estimatePrice || opts.quotedPrice,
      maxPrice: opts.maxPrice || opts.estimatePrice || opts.quotedPrice,
      catalogProductId: opts.catalogProductId,
      productId: opts.productId,
      providerId: opts.providerId,
      server: opts.server === "s1" ? "s1" : "s2",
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
    return order;
  }
  return nokos.getNumber(opts as never);
}

export async function supplierGetStatus(id: string | number) {
  if (useSmscode()) return smscode.getStatus(id);
  if (usePusat()) return pusat.getStatus(id);
  return nokos.getStatus(id);
}

export async function supplierCancel(id: string | number) {
  if (useSmscode()) return smscode.cancelActivation(id);
  if (usePusat()) return pusat.cancelOrder(id);
  return nokos.cancelActivation(id);
}

export async function supplierBalance() {
  if (useSmscode()) return smscode.getBalance();
  if (usePusat()) return pusat.getBalance();
  return nokos.getBalance();
}
