import { formatMoney } from '@social-platform/shared';

// One place for the wallet query keys so the page, the recharge dialog and the
// transaction list read and invalidate the exact same cache entries.
export const walletKeys = {
  balance: (userId) => ['wallet', 'balance', userId],
  transactions: (userId) => ['wallet', 'transactions', userId],
};

/**
 * Format money for display. The API sends integer minor units as numbers; this
 * also tolerates a string/BigInt value (in case a balance is ever serialized
 * from a BigInt column) so a stray type can never crash the screen.
 */
export function showMoney(minor) {
  const n = typeof minor === 'bigint' ? Number(minor) : Number(minor);
  return Number.isFinite(n) ? formatMoney(Math.round(n)) : '—';
}
