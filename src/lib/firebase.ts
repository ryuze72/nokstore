/**
 * Firebase Admin + Firestore
 * Prefer FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
 * (lebih stabil di Vercel daripada JSON satu baris)
 */
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let app: App | null = null;
let db: Firestore | null = null;
let initError: string | null = null;

function normalizePrivateKey(key: string) {
  return key
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .trim();
}

function parseServiceAccount(): {
  projectId: string;
  clientEmail: string;
  privateKey: string;
} | null {
  // 1) Split env (prioritas)
  const projectIdEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmailEnv = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKeyEnv = process.env.FIREBASE_PRIVATE_KEY
    ? normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY)
    : "";

  if (projectIdEnv && clientEmailEnv && privateKeyEnv.includes("BEGIN")) {
    return {
      projectId: projectIdEnv,
      clientEmail: clientEmailEnv,
      privateKey: privateKeyEnv,
    };
  }

  // 2) JSON bundle
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    try {
      let text = raw.trim();
      if (
        (text.startsWith("'") && text.endsWith("'")) ||
        (text.startsWith('"') && text.endsWith('"'))
      ) {
        text = text.slice(1, -1);
      }
      const json = JSON.parse(text) as Record<string, string>;
      const projectId = String(json.project_id || "").trim();
      const clientEmail = String(json.client_email || "").trim();
      const privateKey = normalizePrivateKey(String(json.private_key || ""));
      if (!projectId || !clientEmail || !privateKey.includes("BEGIN")) {
        initError =
          "FIREBASE_SERVICE_ACCOUNT invalid (project_id / client_email / private_key)";
        return null;
      }
      return { projectId, clientEmail, privateKey };
    } catch (e) {
      initError =
        "FIREBASE_SERVICE_ACCOUNT JSON invalid: " +
        (e instanceof Error ? e.message : "parse error");
      return null;
    }
  }

  initError =
    "Firebase env belum lengkap (butuh PROJECT_ID + CLIENT_EMAIL + PRIVATE_KEY)";
  return null;
}

export function hasFirebase() {
  return Boolean(
    (process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY) ||
      process.env.FIREBASE_SERVICE_ACCOUNT
  );
}

export function getFirebaseInitError() {
  return initError;
}

export function getFirebaseApp(): App | null {
  if (app) return app;
  if (getApps().length) {
    app = getApps()[0]!;
    return app;
  }
  if (!hasFirebase()) {
    initError = "Firebase env belum di-set";
    return null;
  }
  const sa = parseServiceAccount();
  if (!sa) return null;
  try {
    app = initializeApp({
      credential: cert({
        projectId: sa.projectId,
        clientEmail: sa.clientEmail,
        privateKey: sa.privateKey,
      }),
      projectId: sa.projectId,
    });
    initError = null;
    return app;
  } catch (e) {
    initError = e instanceof Error ? e.message : "init firebase gagal";
    console.error("[firebase init]", e);
    return null;
  }
}

export function getDb(): Firestore | null {
  if (db) return db;
  const a = getFirebaseApp();
  if (!a) return null;
  try {
    // default database saja (jangan pakai databaseId custom kecuali perlu)
    db = getFirestore(a);
    return db;
  } catch (e) {
    initError = e instanceof Error ? e.message : "getFirestore gagal";
    console.error("[firestore]", e);
    return null;
  }
}

export const col = {
  users: "users",
  ledger: "ledger",
  deposits: "deposits",
  orders: "orders",
  audit: "audit",
  sessions: "sessions",
} as const;
