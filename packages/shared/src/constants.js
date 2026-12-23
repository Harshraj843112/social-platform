// Single source of truth for cross-cutting business constants.
// Both the API and the web app import from here so each rule is defined once.

/** Primary user roles. */
export const ROLES = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  HOST: 'HOST',
  ADMIN: 'ADMIN',
});

/** Administrative subroles (only meaningful when role === ADMIN). */
export const ADMIN_SUBROLES = Object.freeze({
  SUPER_ADMIN: 'SUPER_ADMIN',
  MODERATOR: 'MODERATOR',
  FINANCE_MANAGER: 'FINANCE_MANAGER',
  CUSTOMER_SUPPORT: 'CUSTOMER_SUPPORT',
  HOST_MANAGER: 'HOST_MANAGER',
  MARKETING_MANAGER: 'MARKETING_MANAGER',
});

/** Server-authoritative call lifecycle states. */
export const CALL_STATES = Object.freeze({
  CREATED: 'CREATED',
  RINGING: 'RINGING',
  ACCEPTED: 'ACCEPTED',
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
  FREE_TRIAL: 'FREE_TRIAL',
  AWAITING_PAID_CONSENT: 'AWAITING_PAID_CONSENT',
  PAID_ACTIVE: 'PAID_ACTIVE',
  RECONNECTING: 'RECONNECTING',
  ENDED: 'ENDED',
  FAILED: 'FAILED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
  TIMEOUT: 'TIMEOUT',
  SETTLED: 'SETTLED',
});

/**
 * Allowed call-state transitions. The billing engine (Phase 4) rejects any
 * transition not listed here. Every terminal outcome funnels to SETTLED, which
 * is where final money settlement happens exactly once.
 */
export const CALL_TRANSITIONS = Object.freeze({
  CREATED: ['RINGING', 'CANCELLED', 'FAILED', 'TIMEOUT'],
  RINGING: ['ACCEPTED', 'REJECTED', 'CANCELLED', 'TIMEOUT', 'FAILED'],
  ACCEPTED: ['CONNECTING', 'CANCELLED', 'FAILED'],
  CONNECTING: ['CONNECTED', 'FAILED', 'TIMEOUT', 'CANCELLED'],
  CONNECTED: ['FREE_TRIAL', 'PAID_ACTIVE', 'ENDED', 'FAILED', 'RECONNECTING'],
  FREE_TRIAL: ['AWAITING_PAID_CONSENT', 'ENDED', 'FAILED', 'RECONNECTING'],
  AWAITING_PAID_CONSENT: ['PAID_ACTIVE', 'ENDED', 'TIMEOUT', 'FAILED', 'RECONNECTING'],
  PAID_ACTIVE: ['ENDED', 'FAILED', 'RECONNECTING'],
  RECONNECTING: ['CONNECTED', 'FREE_TRIAL', 'PAID_ACTIVE', 'ENDED', 'FAILED', 'TIMEOUT'],
  ENDED: ['SETTLED'],
  FAILED: ['SETTLED'],
  REJECTED: ['SETTLED'],
  CANCELLED: ['SETTLED'],
  TIMEOUT: ['SETTLED'],
  SETTLED: [],
});

/** States in which paid billing may accrue. */
export const BILLABLE_STATES = Object.freeze(['PAID_ACTIVE']);

/** Currency handled in integer minor units (paise). Never use floats for money. */
export const CURRENCY = Object.freeze({
  CODE: 'INR',
  MINOR_UNITS_PER_MAJOR: 100, // 1 INR = 100 paise
});

/** Settings categories used by the AppSetting table. */
export const SETTING_CATEGORIES = Object.freeze({
  CALLING: 'CALLING',
  WALLET: 'WALLET',
  COMMISSION: 'COMMISSION',
  GENERAL: 'GENERAL',
});

/**
 * Default, admin-editable business rules. Seeded into AppSetting and used as a
 * fallback when a row is missing. NOTHING here is hardcoded at a call site — the
 * engine reads AppSetting, which falls back to these. Money is in minor units.
 */
export const DEFAULT_SETTINGS = Object.freeze({
  'calling.freeTrialSeconds': { value: 15, category: SETTING_CATEGORIES.CALLING },
  'calling.audioPricePerMinuteMinor': { value: 500, category: SETTING_CATEGORIES.CALLING }, // ₹5.00/min
  'calling.videoPricePerMinuteMinor': { value: 900, category: SETTING_CATEGORIES.CALLING }, // ₹9.00/min
  'calling.lowBalanceWarningSeconds': { value: 20, category: SETTING_CATEGORIES.CALLING },
  'calling.ringTimeoutSeconds': { value: 45, category: SETTING_CATEGORIES.CALLING },
  'commission.platformPercent': { value: 30, category: SETTING_CATEGORIES.COMMISSION }, // platform keeps 30%
  'wallet.minRechargeMinor': { value: 1000, category: SETTING_CATEGORIES.WALLET }, // ₹10.00
  'wallet.minWithdrawalMinor': { value: 50000, category: SETTING_CATEGORIES.WALLET }, // ₹500.00
  'referral.referrerBonusMinor': { value: 5000, category: SETTING_CATEGORIES.WALLET }, // ₹50.00 to the inviter
  'referral.referredBonusMinor': { value: 2500, category: SETTING_CATEGORIES.WALLET }, // ₹25.00 welcome bonus
  'premium.monthlyPriceMinor': { value: 30000, category: SETTING_CATEGORIES.WALLET }, // ₹300.00 / month (spent from coins)
  'premium.monthlyDays': { value: 30, category: SETTING_CATEGORIES.WALLET }, // days of premium per purchase
});

/**
 * Preset top-up plans ("coin packs") in integer minor units, offered over the
 * (currently mock) recharge. These are PRESENTATION presets only — the recharge
 * endpoint still validates the chosen amount against `wallet.minRechargeMinor`,
 * and there is no bonus/promo credit (no separate money path). `popular` marks
 * the one highlighted in the UI. Keep them sorted ascending.
 */
/**
 * Bounds for a host's own per-minute call rate (integer minor units). A rate must
 * be within these bounds; null means "use the platform default for that type".
 * The floor keeps a rate meaningful; the cap protects callers from an extreme
 * surprise rate (the rate is always disclosed before the paid phase, with a free
 * trial and explicit consent).
 */
export const HOST_RATE_BOUNDS = Object.freeze({ minMinor: 100, maxMinor: 100000 }); // ₹1 – ₹1000 / min

export const RECHARGE_PLANS = Object.freeze([
  { amountMinor: 10000 }, // ₹100
  { amountMinor: 30000 }, // ₹300
  { amountMinor: 50000, popular: true }, // ₹500
  { amountMinor: 100000 }, // ₹1,000
  { amountMinor: 200000 }, // ₹2,000
  { amountMinor: 500000 }, // ₹5,000
]);

/** Minimum age (years) for the adult age-gate. */
export const MINIMUM_AGE_YEARS = 18;
