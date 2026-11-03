/** Compatibility shim — primary store is Firebase (see firebase.ts / user-store.ts) */
import { hasFirebase } from "./firebase";

export function hasDatabase() {
  return hasFirebase();
}

/** Prisma removed — keep export so old imports don't break at type level */
export const prisma = null as never;
