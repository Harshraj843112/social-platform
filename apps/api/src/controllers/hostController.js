import { parseBody } from '../lib/validate.js';
import {
  getHostStatus,
  applyForHost,
  setAvailability,
  listHostApplications,
  decideHostApplication,
  availabilitySchema,
  decisionSchema,
} from '../lib/hosts.js';

// Host verification + availability endpoints. The user-facing handlers are scoped
// to req.user.id (set by requireAuth), never a body id. The admin handlers are
// mounted behind requireRole('ADMIN') in routes/admin.js.

const str = (value) => (typeof value === 'string' ? value : undefined);

export async function getHostStatusHandler(req, res) {
  res.json(await getHostStatus(req.user.id));
}

export async function applyForHostHandler(req, res) {
  res.json(await applyForHost(req.user.id));
}

export async function setAvailabilityHandler(req, res) {
  const { isAvailable } = parseBody(availabilitySchema, req.body);
  res.json(await setAvailability(req.user.id, isAvailable));
}

export async function listHostApplicationsHandler(req, res) {
  res.json(await listHostApplications({ cursor: str(req.query.cursor), limit: req.query.limit }));
}

export async function decideHostApplicationHandler(req, res) {
  const { decision } = parseBody(decisionSchema, req.body);
  res.json(await decideHostApplication(req.params.userId, decision));
}
