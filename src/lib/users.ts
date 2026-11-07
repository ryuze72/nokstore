/**
 * Compatibility re-exports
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

export {
  bindDeposit,
  getDeposit as peekDeposit,
  getDeposit as claimDeposit,
  autoCreditIfPaid,
  availableFloat,
  totalUserBalances,
} from "./deposits";
