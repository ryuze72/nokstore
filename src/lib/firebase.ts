/**
 * Firebase Admin + Firestore
 */
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let app: App | null = null;
let db: Firestore | null = null;
let initError: string | null = null;

function parseServiceAccount(): {
  projectId: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    try {
      let text = raw.trim();
      // hapus wrapping quotes jika ada
      if (
        (text.startsWith("'") && text.endsWith("'")) ||
        (text.startsWith('"') && text.endsWith('"'))
      ) {
        text = text.slice(1, -1);
      }
      const json = JSON.parse(text) as Record<string, string>;
      const projectId = String(json.project_id || "").trim();
      const clientEmail = String(json.client_email || "").trim();
      let privateKey = String(json.private_key || "");
      // normalisasi newline
      privateKey = privateKey.replace(/\\n/g, "\n").replace(/\r\n/g, "\n");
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

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (projectId && clientEmail && privateKey) {
    privateKey = privateKey.replace(/\\n/g, "\n");
    return { projectId, clientEmail, privateKey };
  }
  initError = "Firebase env belum di-set";
  return null;
}

export function hasFirebase() {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT ||
      (process.env.FIREBASE_PROJECT_ID &&
        process.env.FIREBASE_CLIENT_EMAIL &&
        process.env.FIREBASE_PRIVATE_KEY)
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
    // eksplisit database default (UI Indonesia: "bawaan")
    const databaseId = process.env.FIREBASE_DATABASE_ID || "(default)";
    db = getFirestore(a, databaseId);
    return db;
  } catch (e) {
    // fallback tanpa databaseId
    try {
      db = getFirestore(a);
      return db;
    } catch (e2) {
      initError = e2 instanceof Error ? e2.message : "getFirestore gagal";
      console.error("[firestore]", e2);
      return null;
    }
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
