import { z } from 'zod';

// Pure chat domain logic shared by the API (message validation, conversation ids,
// unread counts, delivery-state rules) and the web app. No DB or sockets here —
// Socket.IO transport and Prisma persistence live in the API's chat module later.

/** Message kinds. TEXT only for now; media/system kinds can be added later. */
export const MESSAGE_TYPES = Object.freeze({
  TEXT: 'TEXT',
});

/** A message's delivery lifecycle — strictly forward: SENT -> DELIVERED -> READ. */
export const MESSAGE_STATES = Object.freeze({
  SENT: 'SENT',
  DELIVERED: 'DELIVERED',
  READ: 'READ',
});

// Rank used to enforce forward-only progression.
const STATE_ORDER = Object.freeze({
  [MESSAGE_STATES.SENT]: 0,
  [MESSAGE_STATES.DELIVERED]: 1,
  [MESSAGE_STATES.READ]: 2,
});

export const MESSAGE_MAX_LENGTH = 2000;

/** Validation for an outgoing message. The body is trimmed; type defaults to TEXT. */
export const messageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'A message cannot be empty.')
    .max(MESSAGE_MAX_LENGTH, `A message cannot exceed ${MESSAGE_MAX_LENGTH} characters.`),
  type: z.enum([MESSAGE_TYPES.TEXT]).default(MESSAGE_TYPES.TEXT),
});

/**
 * Deterministic, order-independent id for the conversation between two users:
 * conversationId(a, b) === conversationId(b, a). Throws on a self-pair (a === b)
 * — a user cannot hold a conversation with themselves — and on empty/non-string
 * ids. cuid ids contain no underscore, so '__' is a safe separator.
 */
export function conversationId(userIdA, userIdB) {
  if (typeof userIdA !== 'string' || typeof userIdB !== 'string' || !userIdA || !userIdB) {
    throw new TypeError('conversationId requires two non-empty string user ids');
  }
  if (userIdA === userIdB) {
    throw new Error('A conversation needs two different users (no self-chat).');
  }
  return [userIdA, userIdB].sort().join('__');
}

/**
 * May a message move from state `from` to state `to`? Forward-only along
 * SENT -> DELIVERED -> READ. A same-state move is allowed as an idempotent no-op
 * (a repeated delivery/read receipt changes nothing), so it returns true but the
 * caller should treat it as "nothing to write". Backward moves and unknown states
 * return false.
 */
export function canAdvanceMessageState(from, to) {
  const a = STATE_ORDER[from];
  const b = STATE_ORDER[to];
  if (a === undefined || b === undefined) return false;
  return b >= a;
}

/**
 * Count the messages addressed to `forUserId` that are not yet READ. Each message
 * is shaped { recipientId, state }. Messages the user sent, or ones already READ,
 * are not counted.
 */
export function unreadCount(messages, forUserId) {
  if (!Array.isArray(messages)) {
    throw new TypeError('unreadCount requires an array of messages');
  }
  return messages.reduce((count, message) => {
    if (!message || message.recipientId !== forUserId) return count;
    return message.state === MESSAGE_STATES.READ ? count : count + 1;
  }, 0);
}
