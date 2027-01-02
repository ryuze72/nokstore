/**
 * Supplier router:
 * - server=s3 → Nomerin (Provider Prioritas Noko) when NOMERIN_API_KEY is configured
 * - server=s1|s2 (or s3 fallback) → SMSCode.gg primary, Nokos REST fallback
 */
import * as smscode from "./smscode";
import * as nokos from "./nokos";
import * as nomerin from "./nomerin";

function useSmscode() {
  return smscode.isConfigured();
}

function useNomerinFor(server?: "s1" | "s2" | "s3") {
  return server === "s3" && nomerin.isConfigured();
}

export async function supplierServices(server?: "s1" | "s2" | "s3") {
  if (useNomerinFor(server)) {
    const r = await nomerin.getServices();
    return { ...r, supplier: "nomerin" as const };
  }
  if (useSmscode()) {
    const r = await smscode.getServices();
    return { ...r, supplier: "smscode" as const };
  }
  return nokos.getServices(server);
}

export async function supplierCountries(server?: "s1" | "s2" | "s3", service?: string) {
  if (useNomerinFor(server)) {
    const r = await nomerin.getCountries(service);
    return { ...r, supplier: "nomerin" as const };
  }
  if (useSmscode()) {
    const r = await smscode.getCountries();
    return { ...r, supplier: "smscode" as const };
  }
  return nokos.getCountries(server, service);
}

export async function supplierPrices(
  service?: string,
  country?: number,
  max?: number,
  server?: "s1" | "s2" | "s3"
) {
  if (useNomerinFor(server)) {
    const r = await nomerin.getPrices(service, country);
    return { ...r, supplier: "nomerin" as const };
  }
  if (useSmscode()) {
    const smsServer: "s1" | "s2" = server === "s2" || server === "s3" ? "s2" : "s1";
    const r = await smscode.getPrices(service, country, max, smsServer);
    return { ...r, supplier: "smscode" as const };
  }
  return nokos.getPrices(service, country, server || "s1");
}

export async function supplierQuote(opts: {
  service: string;
  country?: number;
  server?: "s1" | "s2" | "s3";
  productId?: number;
  catalogProductId?: number;
  providerId?: string;
}) {
  if (useNomerinFor(opts.server)) {
    // Nomerin prices are verified via its getPrices list
    const pr = await nomerin.getPrices(opts.service, opts.country);
    if (!pr.success || !pr.data?.rows?.length) {
      return {
        ok: false as const,
        error: pr.error || "Stok Prioritas Noko tidak tersedia untuk layanan ini",
      };
    }
    const row =
      pr.data.rows.find((r) => opts.country != null && Number(r.countryId) === Number(opts.country)) ||
      pr.data.rows[0]!;
    return {
      ok: true as const,
      supplier: "nomerin" as const,
      quote: {
        countryId: Number(row.countryId),
        countryName: "Indonesia",
        serviceName: opts.service,
        costIdr: Number(row.costIdr || 0),
        sellPrice: Number(row.priceIdr || 0),
        productId: undefined as number | undefined,
        catalogProductId: undefined as number | undefined,
      },
    };
  }
  if (useSmscode()) {
    const smsServer: "s1" | "s2" = opts.server === "s2" || opts.server === "s3" ? "s2" : "s1";
    const q = await smscode.resolveProductQuote({
      service: opts.service,
      country: opts.country,
      productId: opts.productId,
      catalogProductId: opts.catalogProductId,
      providerId: opts.providerId,
      server: smsServer,
    });
    if (!q.ok) return q;
    return { ok: true as const, supplier: "smscode" as const, quote: q.quote };
  }
  return { ok: false as const, error: "" };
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
  if (useNomerinFor(opts.server)) {
    return nomerin.getNumber({
      service: opts.service,
      country: opts.country,
      estimatePrice: opts.estimatePrice,
      idempotencyKey: opts.idempotencyKey,
    });
  }
  if (useSmscode()) {
    const smsServer: "s1" | "s2" = opts.server === "s2" || opts.server === "s3" ? "s2" : "s1";
    return smscode.getNumber({
      service: opts.service,
      country: opts.country ?? 7,
      idempotencyKey: opts.idempotencyKey,
      estimatePrice: opts.estimatePrice || opts.quotedPrice,
      maxPrice: opts.maxPrice || opts.estimatePrice || opts.quotedPrice,
      catalogProductId: opts.catalogProductId,
      productId: opts.productId,
      providerId: opts.providerId,
      server: smsServer,
    });
  }
  return nokos.getNumber(opts as never);
}

export async function supplierGetStatus(id: string | number, hintSupplier?: string) {
  if (hintSupplier === "nomerin" && nomerin.isConfigured()) {
    return nomerin.getStatus(id);
  }
  if (hintSupplier === "nokos") {
    return nokos.getStatus(id);
  }
  if (useSmscode()) {
    const r = await smscode.getStatus(id);
    if (r.success) return r;
    if (nomerin.isConfigured()) {
      const nr = await nomerin.getStatus(id);
      if (nr.success) return nr;
    }
    return r;
  }
  return nokos.getStatus(id);
}

export async function supplierCancel(id: string | number, hintSupplier?: string) {
  if (hintSupplier === "nomerin" && nomerin.isConfigured()) {
    return nomerin.cancelActivation(id);
  }
  if (hintSupplier === "nokos") {
    return nokos.cancelActivation(id);
  }
  if (useSmscode()) {
    const r = await smscode.cancelActivation(id);
    if (r.success) return r;
    if (nomerin.isConfigured() && /not found|tidak valid|404/i.test(String(r.error || ""))) {
      const nr = await nomerin.cancelActivation(id);
      if (nr.success) return nr;
    }
    return r;
  }
  return nokos.cancelActivation(id);
}

export async function supplierBalance() {
  if (useSmscode()) return smscode.getBalance();
  return nokos.getBalance();
}
