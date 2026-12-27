import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Heart,
  MessageCircle,
  Phone,
  Video,
  Gift,
  MoreHorizontal,
  Flag,
  Ban,
  BadgeCheck,
  MapPin,
  Star,
} from 'lucide-react';
import { isOnline } from '@social-platform/shared';
import { useT } from '../../lib/i18n.js';
import { api } from '../../lib/api.js';
import { useLike, useBlock } from './useSocial.js';
import { useCallStore } from '../calls/callStore.js';
import GiftDialog from '../gifts/GiftDialog.jsx';
import ReportDialog from './ReportDialog.jsx';

/** Initials from a display name, for the no-photo fallback. */
function initialsOf(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** A rupee-per-minute label from minor units, or null when no rate is set. */
function rateLabel(minor) {
  if (minor == null) return null;
  return `₹${Math.round(minor / 100)}/min`;
}

// A single discovery result — photography-led. The portrait fills the card; name,
// age, verification, availability and a short interest list sit on a readable
// overlay. Only the three primary actions (like, message, call) are visible;
// video, gift and the safety actions (report/block) live in an overflow menu so
// the card is never a wall of buttons. Shows only the public, privacy-safe fields
// the API returns (age, never date of birth; coarse city only).
export default function ProfileCard({ profile, actions = true }) {
  const {
    id,
    displayName,
    age,
    city,
    gender,
    languages,
    interests,
    avatarUrl,
    verificationStatus,
    lastSeenAt,
    isPremium,
    isAvailable,
    audioRateMinor,
    videoRateMinor,
  } = profile;
  const t = useT();
  const online = isOnline(lastSeenAt);
  const verified = verificationStatus === 'VERIFIED';
  const tags = [...(interests ?? []), ...(languages ?? [])].slice(0, 3);
  const subtitle = [gender, city].filter(Boolean).join(' · ');
  const price = rateLabel(audioRateMinor ?? videoRateMinor);

  const like = useLike();
  const block = useBlock();
  const startCall = useCallStore((s) => s.startCall);
  const callBusy = useCallStore((s) => s.phase !== 'idle');
  const navigate = useNavigate();
  const [liked, setLiked] = useState(false);
  const [matched, setMatched] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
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
    if (liked) return;
    like.mutate(id, {
      onSuccess: (res) => {
        setLiked(true);
        setMatched(Boolean(res?.match));
      },
    });
  }

  function onBlock() {
    setMenuOpen(false);
    block.mutate(id, { onSuccess: () => setHidden(true) });
  }

  const showImage = avatarUrl && !imgFailed;

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl bg-surface shadow-card ring-1 ring-border transition duration-200 hover:-translate-y-0.5 hover:shadow-float">
      {/* Portrait */}
      <div className="relative aspect-[4/5] w-full bg-surface2">
        {showImage ? (
          <img
            src={avatarUrl}
            alt={displayName}
            loading="lazy"
            className="h-full w-full object-cover"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/80 to-secondary/80 text-4xl font-semibold text-white"
            role="img"
            aria-label={displayName}
          >
            {initialsOf(displayName)}
          </div>
        )}

        {/* Top markers */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2.5">
          <div className="flex items-center gap-1.5">
            {online && (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                {t('common.onlineNow')}
              </span>
            )}
            {isAvailable && !online && (
              <span className="rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                {t('host.availableOn')}
              </span>
            )}
          </div>
          {price && (
            <span className="rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              {price}
            </span>
          )}
        </div>

        {/* Bottom gradient + identity */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-3 pt-10">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-lg font-semibold leading-tight text-white">
              {displayName}
              {age != null && <span className="font-normal opacity-90"> · {age}</span>}
            </h3>
            {verified && <BadgeCheck className="h-4 w-4 shrink-0 text-white" aria-label={t('common.verified')} />}
            {isPremium && <Star className="h-4 w-4 shrink-0 fill-current text-warning" aria-label={t('nav.premium')} />}
          </div>
          {subtitle && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-white/85">
              {city && <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />}
              {subtitle}
            </p>
          )}
          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Action bar */}
      {actions && (
        <div className="relative flex items-center gap-2 p-3">
          <button
            type="button"
            onClick={onLike}
            disabled={like.isPending}
            aria-pressed={liked}
            aria-label={matched ? t('discovery.matched') : liked ? t('discovery.liked') : t('discovery.like')}
            title={matched ? t('discovery.matched') : t('discovery.like')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border text-secondary transition hover:bg-secondary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <Heart className="h-5 w-5" fill={liked ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={onMessage}
            disabled={opening}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-semibold text-white transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <MessageCircle className="h-4 w-4" />
            {t('discovery.message').replace(/^💬\s*/, '')}
          </button>

          <button
            type="button"
            onClick={() => startCall({ id, displayName, avatarUrl }, 'AUDIO')}
            disabled={callBusy}
            aria-label={t('discovery.call')}
            title={t('discovery.call')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border text-ink transition hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <Phone className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={t('common.more')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border text-ink transition hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden="true" />
              <div
                role="menu"
                className="absolute bottom-14 right-3 z-20 w-44 overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-float"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    startCall({ id, displayName, avatarUrl }, 'VIDEO');
                  }}
                  disabled={callBusy}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-ink transition hover:bg-surface2 disabled:opacity-50"
                >
                  <Video className="h-4 w-4 text-muted" /> {t('discovery.videoCall').replace(/^🎥\s*/, '')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setGiftOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-ink transition hover:bg-surface2"
                >
                  <Gift className="h-4 w-4 text-muted" /> {t('discovery.sendGift').replace(/^🎁\s*/, '')}
                </button>
                <div className="my-1 h-px bg-border" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setReportOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-ink transition hover:bg-surface2"
                >
                  <Flag className="h-4 w-4 text-muted" /> {t('common.report')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={onBlock}
                  disabled={block.isPending}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-error transition hover:bg-error/10 disabled:opacity-50"
                >
                  <Ban className="h-4 w-4" /> {t('common.block')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {reportOpen && (
        <ReportDialog targetUserId={id} displayName={displayName} onClose={() => setReportOpen(false)} />
      )}
      {giftOpen && (
        <GiftDialog recipientId={id} displayName={displayName} onClose={() => setGiftOpen(false)} />
      )}
    </div>
  );
}
