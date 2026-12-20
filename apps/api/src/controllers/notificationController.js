import * as notifications from '../lib/notifications.js';

// Notification bell HTTP surface. Every action is scoped to req.user.id, so a
// user only ever reads or clears their own notifications.

export async function getNotifications(req, res) {
  const { cursor, limit } = req.query;
  res.json(await notifications.listNotifications(req.user.id, { cursor, limit }));
}

export async function postRead(req, res) {
  res.json(await notifications.markRead(req.params.id, req.user.id));
}

export async function postReadAll(req, res) {
  res.json(await notifications.markAllRead(req.user.id));
}
