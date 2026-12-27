import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { Avatar } from '@social-platform/ui';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import { useT } from '../../lib/i18n.js';
import { walletKeys, showMoney } from '../wallet/queries.js';
import { useConversations } from '../chat/useChat.js';

// Home-screen right rail (large desktop only): a compact wallet + profile cluster,
// recent conversations, and a rotating conversation-starter prompt. It reuses the
// existing wallet and chat data hooks — no new endpoints, no fabricated activity.

const STARTERS = [
  'Which song is on repeat this week?',
  'Tea or coffee — and why so strongly?',
  'Best place you have travelled to?',
  'What made you smile today?',
  'A movie everyone should watch once?',
];

function timeLabel(value) {
  if (!value) return '';
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function RightRail() {
  const t = useT();
  const user = useAuth((s) => s.user);

  const walletQ = useQuery({
    queryKey: walletKeys.balance(user?.id),
    queryFn: () => api.get('/wallet/me'),
    enabled: Boolean(user?.id),
  });
  const convos = useConversations();
  const conversations = (convos.data?.pages.flatMap((p) => p.conversations ?? []) ?? []).slice(0, 5);
  const starter = STARTERS[new Date().getDate() % STARTERS.length];
  const balance = walletQ.data?.wallet?.totalMinor;

  return (
    <aside className="hidden w-[340px] shrink-0 flex-col gap-6 border-l border-border px-5 py-6 xl:flex">
      {/* Wallet + profile cluster */}
      <div className="flex items-center justify-end gap-3">
        <Link
          to="/wallet"
          className="inline-flex items-center gap-2 rounded-full bg-soft px-3 py-1.5 text-sm font-semibold text-primary transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Wallet className="h-4 w-4" />
          {balance != null ? showMoney(balance) : '—'}
        </Link>
        <Link to="/profile" title={user?.displayName}>
          <Avatar src={user?.avatarUrl} name={user?.displayName} size={38} />
        </Link>
      </div>

      {/* Recent chats */}
      <section>
        <h2 className="mb-3 text-base font-bold text-ink">{t('home.recentChats')}</h2>
        {conversations.length === 0 ? (
          <p className="text-sm text-muted">{t('chat.emptyTitle')}</p>
        ) : (
          <ul className="space-y-1">
            {conversations.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/chat/${c.id}`}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="shrink-0">
                    <Avatar src={c.peer?.avatarUrl} name={c.peer?.displayName} size={40} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-ink">
                        {c.peer?.displayName ?? t('chat.someone')}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted">{timeLabel(c.lastMessageAt)}</span>
                    </div>
                    <p className={`truncate text-xs ${c.unreadCount > 0 ? 'font-medium text-ink' : 'text-muted'}`}>
                      {c.lastMessage ? `${c.lastMessage.mine ? t('chat.youPrefix') : ''}${c.lastMessage.body}` : t('chat.noMessages')}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Conversation starter */}
      <section>
        <h2 className="mb-3 text-base font-bold text-ink">{t('home.convStarter')}</h2>
        <div className="rounded-2xl bg-soft p-5">
          <p className="text-lg font-semibold italic leading-snug text-primary">“{starter}”</p>
        </div>
      </section>
    </aside>
  );
}
