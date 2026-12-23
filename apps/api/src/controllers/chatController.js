import { z } from 'zod';
import { parseBody } from '../lib/validate.js';
import { emitToUser } from '../lib/realtime.js';
import * as chat from '../lib/chat.js';

// Thin HTTP surface for 1:1 chat. The acting user always comes from the session
// (req.user.id), never the body, so no one can post as someone else. Sending a
// message pushes a realtime chat:message to the recipient; marking read pushes a
// chat:read receipt to the other participant.

const sendSchema = z.object({
  toUserId: z.string().trim().min(1),
  body: z.string().min(1).max(2000),
});

const openSchema = z.object({ userId: z.string().trim().min(1) });

const muteSchema = z.object({ muted: z.boolean() });

export async function getConversations(req, res) {
  const { cursor, limit } = req.query;
  res.json(await chat.listConversations(req.user.id, { cursor, limit }));
}

export async function postOpen(req, res) {
  const { userId } = parseBody(openSchema, req.body);
  const convo = await chat.getOrCreateConversation(req.user.id, userId);
  res.status(201).json({ conversationId: convo.id });
}

export async function getMessages(req, res) {
  const { cursor, limit } = req.query;
  res.json(await chat.listMessages(req.params.id, req.user.id, { cursor, limit }));
}

export async function postMessage(req, res) {
  const { toUserId, body } = parseBody(sendSchema, req.body);
  const result = await chat.sendMessage(req.user.id, toUserId, body);
  emitToUser(result.recipientId, 'chat:message', {
    conversationId: result.conversationId,
    message: { ...result.message, mine: false },
  });
  res.status(201).json({ conversationId: result.conversationId, message: result.message });
}

export async function postMute(req, res) {
  const { muted } = parseBody(muteSchema, req.body);
  res.json(await chat.setConversationMuted(req.params.id, req.user.id, muted));
}

export async function postRead(req, res) {
  const { read, peerId } = await chat.markRead(req.params.id, req.user.id);
  if (read > 0) emitToUser(peerId, 'chat:read', { conversationId: req.params.id });
  res.json({ read });
}
