import { z } from 'zod';
import { parseBody } from '../lib/validate.js';
import { listSettings, updateSetting } from '../lib/adminSettings.js';
import { listReports, resolveReport, reportStats } from '../lib/adminModeration.js';
import { listUsers, setUserStatus } from '../lib/adminUsers.js';
import { overview } from '../lib/adminStats.js';
import { analytics } from '../lib/adminAnalytics.js';

// Admin console endpoints. Every route is mounted behind requireAuth +
// requireRole('ADMIN') (see routes/admin.js), so these handlers assume an
// authenticated admin. Input is validated with Zod; the acting admin id comes
// from req.user.id, never the body.

const str = (value) => (typeof value === 'string' ? value : undefined);

const settingSchema = z.object({
  key: z.string().trim().min(1),
  value: z.number().int(),
});

const resolveSchema = z.object({
  status: z.enum(['RESOLVED', 'DISMISSED']),
  suspendReported: z.boolean().optional(),
});

const statusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});

export async function getSettingsList(req, res) {
  res.json(await listSettings());
}

export async function patchSetting(req, res) {
  const { key, value } = parseBody(settingSchema, req.body);
  res.json(await updateSetting(key, value));
}

export async function getReportStats(req, res) {
  res.json(await reportStats());
}

export async function getReports(req, res) {
  res.json(
    await listReports({
      status: str(req.query.status),
      reason: str(req.query.reason),
      cursor: str(req.query.cursor),
      limit: req.query.limit,
    }),
  );
}

export async function postResolveReport(req, res) {
  const data = parseBody(resolveSchema, req.body);
  res.json(await resolveReport(req.params.id, req.user.id, data));
}

export async function getUsers(req, res) {
  res.json(
    await listUsers({
      query: str(req.query.query),
      role: str(req.query.role),
      status: str(req.query.status),
      cursor: str(req.query.cursor),
      limit: req.query.limit,
    }),
  );
}

export async function patchUserStatus(req, res) {
  const { status } = parseBody(statusSchema, req.body);
  res.json(await setUserStatus(req.params.id, status));
}

export async function getOverview(req, res) {
  res.json(await overview());
}

export async function getAnalytics(req, res) {
  res.json(await analytics({ days: req.query.days }));
}
