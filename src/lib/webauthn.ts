/**
 * Minimal WebAuthn (Face ID / Touch ID) for admin console.
 * Stores credential in Redis. Challenge is short-lived.
 */
import { getRedis, hasRedis } from "./redis";

const CRED_KEY = "admin:webauthn:cred";
const CHAL_KEY = "admin:webauthn:challenge";
const CHAL_TTL = 120; // seconds

export type StoredCred = {
  id: string; // base64url credential id
  publicKey: string; // base64url
  counter: number;
  createdAt: number;
};

function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "====".slice(s.length % 4);
  const b64 = s.replace(/-/g, "+") .replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function getStoredCred(): Promise<StoredCred | null> {
  if (!hasRedis()) return null;
  const r = getRedis()!;
  const raw = await r.get<string>(CRED_KEY);
  if (!raw) return null;
  try {
    return typeof raw === "string" ? JSON.parse(raw) : (raw as any);
  } catch {
    return null;
  }
}

export async function saveCred(c: StoredCred) {
  if (!hasRedis()) throw new Error("Redis belum di-set");
  const r = getRedis()!;
  await r.set(CRED_KEY, JSON.stringify(c));
}

export async function clearCred() {
  if (!hasRedis()) return;
  await getRedis()!.del(CRED_KEY);
}

export async function newChallenge(): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const chal = b64url(bytes);
  if (hasRedis()) {
    await getRedis()!.set(CHAL_KEY, chal, { ex: CHAL_TTL });
  }
  return chal;
}

export async function takeChallenge(): Promise<string | null> {
  if (!hasRedis()) return null;
  const r = getRedis()!;
  const chal = await r.get<string>(CHAL_KEY);
  if (chal) await r.del(CHAL_KEY);
  return chal || null;
}

export { b64url, fromB64url };
