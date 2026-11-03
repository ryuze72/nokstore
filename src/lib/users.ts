/**
 * Compatibility re-exports — storefront previously imported @/lib/users
 * Permanent implementation lives in user-store.ts
 */
export {
  register,
  login,
  logout,
  userFromToken,
  listUsers,
  creditUser,
  debitUser,
  getUserPublic as getUser,
  type PublicUser,
} from "./user-store";

// legacy helpers used by older nokos route
const pending = new Map<string, { userId: string; amount: number }>();

export function bindDeposit(trxId: string, userId: string, amount: number) {
  pending.set(trxId, { userId, amount: Math.round(amount) });
}

export function claimDeposit(trxId: string) {
  return pending.get(trxId) || null;
}

export function peekDeposit(trxId: string) {
  return pending.get(trxId) || null;
}
