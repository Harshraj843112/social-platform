import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Badge, Button, Card, CardContent } from '@social-platform/ui';
import { isOnline } from '@social-platform/shared';
import { api } from '../../lib/api.js';
import { useLike, useBlock } from './useSocial.js';
import { useCallStore } from '../calls/callStore.js';
import GiftDialog from '../gifts/GiftDialog.jsx';
import ReportDialog from './ReportDialog.jsx';

// A single discovery result. Shows only the public, privacy-safe fields the API
// returns (age, never date of birth; coarse city only). With `actions` (the
// default) it carries Like / Block / Report controls; the matches page renders
// it with actions={false} for a plain display.
export default function ProfileCard({ profile, actions = true }) {
  const { id, displayName, age, city, gender, languages, interests, avatarUrl, verificationStatus, lastSeenAt, isPremium } =
    profile;
  const online = isOnline(lastSeenAt);
  const tags = [...(languages ?? []), ...(interests ?? [])].slice(0, 4);
  const subtitle = [gender, city].filter(Boolean).join(' · ');

  const like = useLike();
  const block = useBlock();
  const startCall = useCallStore((s) => s.startCall);
  const callBusy = useCallStore((s) => s.phase !== 'idle');
  const navigate = useNavigate();
  const [liked, setLiked] = useState(false);
  const [matched, setMatched] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [opening, setOpening] = useState(false);

  if (hidden) return null; // just blocked — drop immediately (the list also refetches)

  async function onMessage() {
    setOpening(true);
    try {
      const { conversationId } = await api.post('/chat/conversations', { userId: id });
      navigate(`/chat/${conversationId}`);
    } catch {
      setOpening(false); // stay on the card; the user can retry
    }
  }

  function onLike() {
    like.mutate(id, {
      onSuccess: (res) => {
        setLiked(true);
        setMatched(Boolean(res?.match));
      },
    });
  }

  function onBlock() {
    block.mutate(id, { onSuccess: () => setHidden(true) });
  }

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col items-center gap-3 p-4 text-center">
        <div className="relative">
          <Avatar src={avatarUrl} name={displayName} size={72} />
          {online && (
            <span
              className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-surface bg-success"
              title="Online now"
              aria-label="Online now"
            />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center justify-center gap-1.5">
            <span className="truncate font-semibold text-ink">{displayName}</span>
            {age != null && <span className="text-sm text-ink opacity-70">· {age}</span>}
          </div>
          <div className="mt-0.5 truncate text-xs text-ink opacity-60">{subtitle || '—'}</div>
        </div>
        {(isPremium || verificationStatus === 'VERIFIED') && (
          <div className="flex flex-wrap justify-center gap-1.5">
            {isPremium && <Badge tone="primary">Premium</Badge>}
            {verificationStatus === 'VERIFIED' && <Badge tone="success">Verified</Badge>}
          </div>
        )}
        {tags.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5">
            {tags.map((tag) => (
              <Badge key={tag} tone="neutral">
                {tag}
              </Badge>
            ))}
          </div>
        )}

        {actions && (
          <div className="mt-auto w-full space-y-2 pt-2">
            {matched ? (
              <Badge tone="primary">It’s a match! 🎉</Badge>
            ) : (
              <Button
                className="w-full"
                onClick={onLike}
                loading={like.isPending}
                disabled={liked}
              >
                {liked ? 'Liked ♥' : 'Like'}
              </Button>
            )}
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={onMessage}
                loading={opening}
              >
                💬 Message
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => startCall({ id, displayName, avatarUrl }, 'AUDIO')}
                disabled={callBusy}
              >
                📞 Call
              </Button>
            </div>
            <Button variant="outline" className="w-full" onClick={() => setGiftOpen(true)}>
              🎁 Send gift
            </Button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={onBlock}
                loading={block.isPending}
              >
                Block
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => setReportOpen(true)}
              >
                Report
              </Button>
            </div>
          </div>
        )}
      </CardContent>

      {reportOpen && (
        <ReportDialog
          targetUserId={id}
          displayName={displayName}
          onClose={() => setReportOpen(false)}
        />
      )}

      {giftOpen && (
        <GiftDialog recipientId={id} displayName={displayName} onClose={() => setGiftOpen(false)} />
      )}
    </Card>
  );
}
