import { DEFAULT_SETTINGS } from '@social-platform/shared';
import { prisma } from './prisma.js';
import { httpError } from '../middleware/error.js';
import { getSettings, invalidateSettingsCache } from './settings.js';

// Admin view + editing of the business-rule settings. Reads go through
// getSettings (DB overriding the shared defaults); writes are restricted to keys
// that exist in DEFAULT_SETTINGS, validated as non-negative integers, and
// persisted to the AppSetting row — after which the settings cache is cleared so
// hot paths (billing, limits) pick up the change immediately.

/** All effective settings as a list of { key, value, category }, known keys only. */
export async function listSettings() {
  const effective = await getSettings();
  return {
    settings: Object.entries(DEFAULT_SETTINGS).map(([key, meta]) => ({
      key,
      value: effective[key] ?? meta.value,
      category: meta.category,
    })),
  };
}

/** Update one known setting. Rejects unknown keys and non-integer/negative values. */
export async function updateSetting(key, rawValue) {
  const meta = DEFAULT_SETTINGS[key];
  if (!meta) {
    throw httpError(400, 'UNKNOWN_SETTING', `Unknown setting: ${key}`);
  }

  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < 0) {
    throw httpError(400, 'INVALID_SETTING_VALUE', 'A setting value must be a non-negative integer.');
  }
  // The only bounded key today: a commission percent cannot exceed 100.
  const finalValue = key === 'commission.platformPercent' ? Math.min(value, 100) : value;

  await prisma.appSetting.upsert({
    where: { key },
    create: { key, value: finalValue, category: meta.category },
    update: { value: finalValue },
  });
  invalidateSettingsCache();
  return { key, value: finalValue, category: meta.category };
}
