/**
 * Supplier router — SMSCode.gg primary, Nokos REST fallback
 */
import * as smscode from "./smscode";
import * as nokos from "./nokos";

function useSmscode() {
  return smscode.isConfigured();
}

export async function supplierServices() {
  if (useSmscode()) {
    const r = await smscode.getServices();
    return { ...r, supplier: "smscode" as const };
  }
  return nokos.getServices();
}

export async function supplierCountries() {
  if (useSmscode()) {
    const r = await smscode.getCountries();
    return { ...r, supplier: "smscode" as const };
  }
  return nokos.getCountries();
}

export async function supplierPrices(
  service?: string,
  country?: number,
  max?: number,
  server?: "s1" | "s2"
) {
  if (useSmscode()) {
    const r = await smscode.getPrices(service, country, max, server);
    return { ...r, supplier: "smscode" as const };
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
  return nokos.getNumber(opts as never);
}

export async function supplierGetStatus(id: string | number) {
  if (useSmscode()) return smscode.getStatus(id);
  return nokos.getStatus(id);
}

export async function supplierCancel(id: string | number) {
  if (useSmscode()) return smscode.cancelActivation(id);
  return nokos.cancelActivation(id);
}

export async function supplierBalance() {
  if (useSmscode()) return smscode.getBalance();
  return nokos.getBalance();
}
