import { z } from 'zod';
import { GIFT_CATALOG, NOTIFICATION_TYPES } from '@social-platform/shared';
import { parseBody } from '../lib/validate.js';
import { emitToUser } from '../lib/realtime.js';
import { safeNotify } from '../lib/notifications.js';
import * as gifts from '../lib/gifts.js';

// Virtual-gift HTTP surface. The sender is always req.user.id (never the body);
// the money move happens in lib/gifts.js. A successful send pushes a realtime
// gift:received to the recipient so their UI can celebrate + refresh earnings.

const sendSchema = z.object({
  recipientId: z.string().trim().min(1),
  giftCode: z.string().trim().min(1),
});

export function getCatalog(req, res) {
  res.json({ gifts: GIFT_CATALOG });
}

export async function postGift(req, res) {
  const { recipientId, giftCode } = parseBody(sendSchema, req.body);
  const { gift } = await gifts.sendGift(req.user.id, recipientId, giftCode);
  emitToUser(recipientId, 'gift:received', { gift, from: req.user.id });
  await safeNotify(recipientId, {
    type: NOTIFICATION_TYPES.GIFT_RECEIVED,
    title: `You received a ${gift.giftName} 🎁`,
    body: 'Open to see who sent it.',
    data: { giftId: gift.id, giftCode: gift.giftCode, from: req.user.id },
  });
  res.status(201).json({ gift });
}

export async function getHistory(req, res) {
  const { direction, cursor, limit } = req.query;
  res.json(await gifts.listGifts(req.user.id, { direction, cursor, limit }));
}
