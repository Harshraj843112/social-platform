import { parseBody } from '../lib/validate.js';
import {
  createTicketSchema,
  createTicket,
  listMyTickets,
  listAllTickets,
  replyToTicket,
} from '../lib/support.js';

// Support endpoints. A user creates and reads only their OWN tickets
// (req.user.id, never an id from the body). The admin routes are role-gated in
// routes/support.js.

export async function postTicket(req, res) {
  const data = parseBody(createTicketSchema, req.body);
  res.status(201).json(await createTicket(req.user.id, data));
}

export async function getMyTickets(req, res) {
  res.json(await listMyTickets(req.user.id, { cursor: req.query.cursor, limit: req.query.limit }));
}

export async function getAllTickets(req, res) {
  res.json(
    await listAllTickets({
      status: req.query.status,
      cursor: req.query.cursor,
      limit: req.query.limit,
    }),
  );
}

export async function postReply(req, res) {
  res.json(await replyToTicket(req.params.id, { reply: req.body?.reply, status: req.body?.status }));
}
