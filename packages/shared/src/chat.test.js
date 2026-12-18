import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  messageSchema,
  conversationId,
  canAdvanceMessageState,
  unreadCount,
  MESSAGE_STATES,
  MESSAGE_TYPES,
  MESSAGE_MAX_LENGTH,
} from './chat.js';

describe('messageSchema', () => {
  it('accepts a valid message and defaults type to TEXT', () => {
    const parsed = messageSchema.parse({ body: 'hello there' });
    assert.equal(parsed.body, 'hello there');
    assert.equal(parsed.type, MESSAGE_TYPES.TEXT);
  });

  it('trims the body', () => {
    assert.equal(messageSchema.parse({ body: '  hi  ' }).body, 'hi');
  });

  it('rejects an empty or whitespace-only body', () => {
    assert.equal(messageSchema.safeParse({ body: '' }).success, false);
    assert.equal(messageSchema.safeParse({ body: '    ' }).success, false);
  });

  it('rejects a body longer than the limit but accepts one exactly at it', () => {
    assert.equal(messageSchema.safeParse({ body: 'a'.repeat(MESSAGE_MAX_LENGTH + 1) }).success, false);
    assert.equal(messageSchema.safeParse({ body: 'a'.repeat(MESSAGE_MAX_LENGTH) }).success, true);
  });

  it('rejects an unknown message type', () => {
    assert.equal(messageSchema.safeParse({ body: 'x', type: 'IMAGE' }).success, false);
  });
});

describe('conversationId', () => {
  it('is order-independent', () => {
    assert.equal(conversationId('alice', 'bob'), conversationId('bob', 'alice'));
  });

  it('differs for different pairs', () => {
    assert.notEqual(conversationId('alice', 'bob'), conversationId('alice', 'carol'));
  });

  it('throws on a self-pair', () => {
    assert.throws(() => conversationId('alice', 'alice'));
  });

  it('throws on missing or non-string ids', () => {
    assert.throws(() => conversationId('alice', ''));
    assert.throws(() => conversationId('alice', undefined));
    assert.throws(() => conversationId(1, 2));
  });
});

describe('canAdvanceMessageState', () => {
  it('allows forward moves SENT -> DELIVERED -> READ', () => {
    assert.equal(canAdvanceMessageState(MESSAGE_STATES.SENT, MESSAGE_STATES.DELIVERED), true);
    assert.equal(canAdvanceMessageState(MESSAGE_STATES.DELIVERED, MESSAGE_STATES.READ), true);
    assert.equal(canAdvanceMessageState(MESSAGE_STATES.SENT, MESSAGE_STATES.READ), true);
  });

  it('allows a same-state no-op (idempotent receipts)', () => {
    assert.equal(canAdvanceMessageState(MESSAGE_STATES.DELIVERED, MESSAGE_STATES.DELIVERED), true);
  });

  it('rejects backward moves', () => {
    assert.equal(canAdvanceMessageState(MESSAGE_STATES.READ, MESSAGE_STATES.DELIVERED), false);
    assert.equal(canAdvanceMessageState(MESSAGE_STATES.DELIVERED, MESSAGE_STATES.SENT), false);
  });

  it('rejects unknown states', () => {
    assert.equal(canAdvanceMessageState('SENT', 'NOPE'), false);
    assert.equal(canAdvanceMessageState('NOPE', 'READ'), false);
  });
});

describe('unreadCount', () => {
  const messages = [
    { recipientId: 'me', state: MESSAGE_STATES.SENT },
    { recipientId: 'me', state: MESSAGE_STATES.DELIVERED },
    { recipientId: 'me', state: MESSAGE_STATES.READ },
    { recipientId: 'other', state: MESSAGE_STATES.SENT },
  ];

  it('counts only messages to the user that are not yet READ', () => {
    assert.equal(unreadCount(messages, 'me'), 2);
  });

  it('counts per recipient and returns zero for an empty list', () => {
    assert.equal(unreadCount(messages, 'other'), 1);
    assert.equal(unreadCount([], 'me'), 0);
  });

  it('throws on a non-array', () => {
    assert.throws(() => unreadCount(null, 'me'));
  });
});
