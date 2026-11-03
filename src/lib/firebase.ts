/**
 * Firebase Admin + Firestore
 *
 * Env (pilih salah satu):
 * 1) FIREBASE_SERVICE_ACCOUNT = JSON string service account
 * 2) FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
 */
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let app: App | null = null;
let db: Firestore | null = null;

function parseServiceAccount(): Record<string, string> | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    try {
      const json = JSON.parse(raw) as Record<string, string>;
      if (json.private_key) {
        json.private_key = json.private_key.replace(/\\n/g, "\n");
      }
      return json;
    } catch (e) {
      console.error("[firebase] FIREBASE_SERVICE_ACCOUNT invalid JSON", e);
      return null;
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (projectId && clientEmail && privateKey) {
    privateKey = privateKey.replace(/\\n/g, "\n");
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey,
    };
  }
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

export function getFirebaseApp(): App | null {
  if (!hasFirebase()) return null;
  if (app) return app;
  if (getApps().length) {
    app = getApps()[0]!;
    return app;
  }
  const sa = parseServiceAccount();
  if (!sa) return null;
  app = initializeApp({
    credential: cert({
      projectId: sa.project_id,
      clientEmail: sa.client_email,
      privateKey: sa.private_key,
    }),
  });
  return app;
}

export function getDb(): Firestore | null {
  if (db) return db;
  const a = getFirebaseApp();
  if (!a) return null;
  db = getFirestore(a);
  return db;
}

export const col = {
  users: "users",
  ledger: "ledger",
  deposits: "deposits",
  orders: "orders",
  audit: "audit",
  sessions: "sessions",
} as const;
