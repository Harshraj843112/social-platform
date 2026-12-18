import { DEFAULT_SETTINGS } from '@social-platform/shared';
import { prisma } from './prisma.js';
import { logger } from './logger.js';

// Config backbone: the whole app reads business rules from here, never from
// inline constants. DB rows override the shared defaults. A short in-process
// cache keeps hot paths (e.g. per-tick billing) off the DB.
let cache = null;
let cachedAt = 0;
const TTL_MS = 30_000;

const defaultsMap = () =>
  Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([k, v]) => [k, v.value]));

/** Load all settings as a flat { key: value } map, DB overriding defaults. */
export async function getSettings({ force = false } = {}) {
  const now = Date.now();
  if (!force && cache && now - cachedAt < TTL_MS) return cache;

  const defaults = defaultsMap();
  try {
    const rows = await prisma.appSetting.findMany();
    const fromDb = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    cache = { ...defaults, ...fromDb };
    cachedAt = now;
    return cache;
  } catch (err) {
    // Never cache a failure. Fall back to defaults so a transient DB blip does not
    // take pricing offline, but keep trying on the next call.
    logger.warn({ err }, 'getSettings: DB read failed, using shared defaults');
    return defaults;
  }
}

/** Read one setting value by key, falling back to its shared default. */
export async function getSetting(key) {
  const all = await getSettings();
  return all[key];
}

/** Clear the cache (call after an admin updates a setting). */
export function invalidateSettingsCache() {
  cache = null;
  cachedAt = 0;
}
