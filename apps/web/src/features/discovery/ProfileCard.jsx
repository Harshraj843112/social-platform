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
} from 'lucide-react';
import { isOnline } from '@social-platform/shared';
import { useT } from '../../lib/i18n.js';
import { api } from '../../lib/api.js';
import { useLike, useBlock } from './useSocial.js';
import { useCallStore } from '../calls/callStore.js';
import GiftDialog from '../gifts/GiftDialog.jsx';
import ReportDialog from './ReportDialog.jsx';

function initialsOf(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

function rateLabel(minor) {
  if (minor == null) return null;
  return `₹${Math.round(minor / 100)}/min`;
}

// A photography-led discovery card (see docs/design reference). The portrait
// fills the card; a readable overlay carries name/age, a verification tick, a
// one-line interest summary and a prominent "Chat" action. A heart (favourite)
// and an overflow menu (call / video / gift / report / block) sit top-right, so
// the card stays clean instead of showing a wall of buttons. Shows only public,
// privacy-safe fields (age, never date of birth; coarse city only). Paid-host
// pricing is disclosed with a subtle per-minute pill.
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
    audioRateMinor,
    videoRateMinor,
  } = profile;
  const t = useT();
  const online = isOnline(lastSeenAt);
  const verified = verificationStatus === 'VERIFIED';
  const price = rateLabel(audioRateMinor ?? videoRateMinor);
  const interestLine =
    (interests?.length ? interests.slice(0, 2).join(' & ') : null) ||
    [gender, city].filter(Boolean).join(' · ') ||
    (languages?.length ? languages.slice(0, 2).join(', ') : '');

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

  if (hidden) return null;

  async function onMessage() {
    setOpening(true);
    try {
      const { conversationId } = await api.post('/chat/conversations', { userId: id });
      navigate(`/chat/${conversationId}`);
    } catch {
      setOpening(false);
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
    <div className="group relative overflow-hidden rounded-2xl bg-surface shadow-card ring-1 ring-border transition duration-200 hover:shadow-float">
      <div className="relative aspect-[3/4] w-full bg-surface2">
        {showImage ? (
          <img
            src={avatarUrl}
            alt={displayName}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/80 to-secondary/80 text-5xl font-semibold text-white"
            role="img"
            aria-label={displayName}
          >
            {initialsOf(displayName)}
          </div>
        )}

        {/* Paid-host price (disclosure) */}
        {price && (
          <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
            {price}
          </span>
        )}

        {/* Favourite + overflow */}
        {actions && (
          <div className="absolute right-3 top-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onLike}
              disabled={like.isPending}
              aria-pressed={liked}
              aria-label={matched ? t('discovery.matched') : liked ? t('discovery.liked') : t('discovery.like')}
              title={matched ? t('discovery.matched') : t('discovery.like')}
              className="grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60"
            >
              <Heart className="h-5 w-5" fill={liked ? 'currentColor' : 'none'} />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={t('common.more')}
                className="grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                  <div role="menu" className="absolute right-0 top-11 z-20 w-44 overflow-hidden rounded-xl border border-border bg-surface py-1 text-ink shadow-float">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setMenuOpen(false); startCall({ id, displayName, avatarUrl }, 'AUDIO'); }}
                      disabled={callBusy}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-sm transition hover:bg-surface2 disabled:opacity-50"
                    >
                      <Phone className="h-4 w-4 text-muted" /> {t('discovery.call').replace(/^📞\s*/, '')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setMenuOpen(false); startCall({ id, displayName, avatarUrl }, 'VIDEO'); }}
                      disabled={callBusy}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-sm transition hover:bg-surface2 disabled:opacity-50"
                    >
                      <Video className="h-4 w-4 text-muted" /> {t('discovery.videoCall').replace(/^🎥\s*/, '')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setMenuOpen(false); setGiftOpen(true); }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-sm transition hover:bg-surface2"
                    >
                      <Gift className="h-4 w-4 text-muted" /> {t('discovery.sendGift').replace(/^🎁\s*/, '')}
                    </button>
                    <div className="my-1 h-px bg-border" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setMenuOpen(false); setReportOpen(true); }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-sm transition hover:bg-surface2"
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
          </div>
        )}

        {/* Identity overlay */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-4 pt-14">
          <div className="flex items-center gap-1.5">
            {online && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-success ring-2 ring-black/30" aria-label={t('common.onlineNow')} />}
            <h3 className="truncate text-xl font-bold leading-tight text-white">
              {displayName}
              {age != null && <span className="font-semibold">, {age}</span>}
            </h3>
            {verified && <BadgeCheck className="h-5 w-5 shrink-0 fill-sky-500 text-white" aria-label={t('common.verified')} />}
            {isPremium && <span className="text-sm text-amber-300" aria-label={t('nav.premium')}>★</span>}
          </div>
          {interestLine && <p className="mt-0.5 truncate text-sm text-white/90">{interestLine}</p>}
          {actions && (
            <button
              type="button"
              onClick={onMessage}
              disabled={opening}
              className="pointer-events-auto mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink shadow-sm transition hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60"
            >
              <MessageCircle className="h-4 w-4" /> {t('discovery.chat')}
            </button>
          )}
        </div>
      </div>

      {reportOpen && <ReportDialog targetUserId={id} displayName={displayName} onClose={() => setReportOpen(false)} />}
      {giftOpen && <GiftDialog recipientId={id} displayName={displayName} onClose={() => setGiftOpen(false)} />}
    </div>
  );
}
