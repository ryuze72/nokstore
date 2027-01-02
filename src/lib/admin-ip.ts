/**
 * Admin IP allowlist (Redis).
 * Empty list = unlocked (any IP with valid session).
 * Non-empty = only listed IPs may use admin UI/API.
 */

const KEY_IPS = "admin:ip:allow";
const KEY_ENABLED = "admin:ip:enabled";

function redisEnv() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url, token };
}

async function redisCmd(cmd: (string | number)[]): Promise<unknown> {
  const env = redisEnv();
  if (!env) return null;
  const res = await fetch(env.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(cmd),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { result?: unknown };
  return data.result;
}

export function normalizeIp(ip: string): string {
  let s = String(ip || "").trim();
  if (s.startsWith("::ffff:")) s = s.slice(7);
  if (s === "::1") return "127.0.0.1";
  return s;
}

export function extractClientIp(headers: Headers): string {
  const xf = headers.get("x-forwarded-for") || "";
  const first = xf.split(",")[0]?.trim();
  if (first) return normalizeIp(first);
  const real = headers.get("x-real-ip");
  if (real) return normalizeIp(real);
  const cf = headers.get("cf-connecting-ip");
  if (cf) return normalizeIp(cf);
  return "unknown";
}

export async function isIpLockEnabled(): Promise<boolean> {
  const v = await redisCmd(["GET", KEY_ENABLED]);
  if (v == null) return false;
  return String(v) === "1" || String(v) === "true";
}

export async function setIpLockEnabled(on: boolean): Promise<void> {
  await redisCmd(["SET", KEY_ENABLED, on ? "1" : "0"]);
}

export async function listAllowedIps(): Promise<string[]> {
  const v = await redisCmd(["SMEMBERS", KEY_IPS]);
  if (!Array.isArray(v)) return [];
  return v.map((x) => normalizeIp(String(x))).filter(Boolean);
}

export async function addAllowedIp(ip: string): Promise<{ ok: boolean; error?: string }> {
  const n = normalizeIp(ip);
  if (!n || n === "unknown") return { ok: false, error: "IP tidak valid" };
  // basic IPv4 / IPv6 check
  const ipv4 = /^\d{1,3}(\.\d{1,3}){3}$/;
  const ipv6 = /^[0-9a-fA-F:]+$/;
  if (!ipv4.test(n) && !ipv6.test(n)) {
    return { ok: false, error: "Format IP tidak valid" };
  }
  await redisCmd(["SADD", KEY_IPS, n]);
  return { ok: true };
}

export async function removeAllowedIp(ip: string): Promise<void> {
  await redisCmd(["SREM", KEY_IPS, normalizeIp(ip)]);
}

/**
 * true = IP may proceed
 * false = blocked by allowlist
 *
 * Rules:
 * - lock disabled → allow
 * - lock enabled + empty list → block all (safe default after enable)
 * - lock enabled + IP in list → allow
 */
export async function isIpAllowed(ip: string): Promise<boolean> {
  if (process.env.ADMIN_IP_LOCK_OFF === "1" || process.env.ADMIN_IP_LOCK_OFF === "true") {
    return true;
  }
  const enabled = await isIpLockEnabled();
  if (!enabled) return true;
  const list = await listAllowedIps();
  if (list.length === 0) return false;
  const n = normalizeIp(ip);
  return list.includes(n);
}
