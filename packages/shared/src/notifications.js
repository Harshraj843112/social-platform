// Notification types — shared so the API tags a notification and the web app can
// pick an icon/label without a magic string drifting between the two. Kept as a
// stable, admin-independent catalog (like GIFT_CATALOG / LEDGER_TYPES).

export const NOTIFICATION_TYPES = Object.freeze({
  GIFT_RECEIVED: 'GIFT_RECEIVED',
  WITHDRAWAL_DECIDED: 'WITHDRAWAL_DECIDED',
  NEW_MATCH: 'NEW_MATCH',
  MISSED_CALL: 'MISSED_CALL',
});

/** True if `type` is a known notification type. */
export function isValidNotificationType(type) {
  return Object.values(NOTIFICATION_TYPES).includes(type);
}
