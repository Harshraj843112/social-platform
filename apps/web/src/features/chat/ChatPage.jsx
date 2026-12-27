import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar, Badge, Button, Card, Skeleton, Spinner, EmptyState } from '@social-platform/ui';
import { ArrowLeft, Phone, Video, Bell, BellOff, Send, Check, CheckCheck } from 'lucide-react';
import { useAuth } from '../../stores/auth.js';
import { ensureSocket } from '../../lib/socket.js';
import { useT } from '../../lib/i18n.js';
import { useCallStore } from '../calls/callStore.js';
import {
  useConversations,
  useMessages,
  useSendMessage,
  useMarkRead,
  useMuteConversation,
  chatKeys,
  prependMessage,
  markThreadReadInCache,
} from './useChat.js';

// 1:1 chat screen. An inbox (newest-activity first, unread badges) beside the
// open thread. On a phone the list and the thread swap; on a wide screen both
// show at once. Live updates (new messages, read receipts, typing) arrive over
// the shared socket; the server stays the source of truth.

function ChatIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
      <path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7a8.5 8.5 0 0 1-.9-3.8A8.38 8.38 0 0 1 12.5 3 8.38 8.38 0 0 1 21 11.5Z" />
    </svg>
  );
}

function timeLabel(value) {
  if (!value) return '';
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** A stable per-day key, and a friendly label (Today / Yesterday / 12 Dec). */
function dayKey(value) {
  const d = new Date(value);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function dayLabel(value) {
  const d = new Date(value);
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  if (dayKey(value) === dayKey(today)) return 'Today';
  if (dayKey(value) === dayKey(yest)) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export default function ChatPage() {
  const t = useT();
  const { conversationId } = useParams();
  const convos = useConversations();
  const conversations = convos.data?.pages.flatMap((page) => page.conversations ?? []) ?? [];
  const openConvo = conversations.find((c) => c.id === conversationId) ?? null;

  const listPane = conversationId ? 'hidden md:block' : 'block';
  const threadPane = conversationId ? 'block' : 'hidden md:block';

  return (
    <main className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex items-center justify-between">
          <Link to="/app" className="text-sm font-medium text-primary hover:underline">
            {t('common.back')}
          </Link>
          <h1 className="text-lg font-semibold text-ink">{t('nav.messages')}</h1>
        </div>

        <Card className="overflow-hidden ring-1 ring-border">
          <div className="flex h-[72vh] min-h-[440px]">
            <div className={`${listPane} w-full shrink-0 border-r border-border md:w-80`}>
              <ConversationList query={convos} conversations={conversations} activeId={conversationId} />
            </div>
            <div className={`${threadPane} min-w-0 flex-1`}>
              {conversationId ? (
                <Thread conversationId={conversationId} convo={openConvo} />
              ) : (
                <div className="hidden h-full place-items-center p-6 text-center text-sm text-muted md:grid">
                  {t('chat.pickConvo')}
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>
    </main>
  );
}

function ConversationList({ query, conversations, activeId }) {
  const t = useT();
  const { isPending, isError, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = query;

  if (isPending) {
    return (
      <div className="space-y-2 p-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="m-3 rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
        <p>{error?.message || t('chat.listError')}</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
          {t('common.tryAgain')}
        </Button>
      </div>
    );
  }
  if (conversations.length === 0) {
    return (
      <div className="grid h-full place-items-center p-6">
        <EmptyState icon={ChatIcon} title={t('chat.emptyTitle')} message={t('chat.emptyMsg')} />
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <ul className="p-2">
        {conversations.map((c) => (
          <li key={c.id}>
            <Link
              to={`/chat/${c.id}`}
              className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                c.id === activeId ? 'bg-primary/10' : ''
              }`}
            >
              <Avatar src={c.peer?.avatarUrl} name={c.peer?.displayName} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1 truncate text-sm font-semibold text-ink">
                    {c.muted && <BellOff className="h-3.5 w-3.5 shrink-0 text-muted" aria-label={t('chat.muted')} />}
                    <span className="truncate">{c.peer?.displayName ?? t('chat.someone')}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">{timeLabel(c.lastMessageAt)}</span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <span className={`truncate text-xs ${c.unreadCount > 0 ? 'font-medium text-ink' : 'text-muted'}`}>
                    {c.lastMessage
                      ? `${c.lastMessage.mine ? t('chat.youPrefix') : ''}${c.lastMessage.body}`
                      : t('chat.noMessages')}
                  </span>
                  {c.unreadCount > 0 && (
                    <Badge tone="primary" className="shrink-0">
                      {c.unreadCount}
                    </Badge>
                  )}
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {hasNextPage && (
        <div className="p-3">
          <Button variant="outline" size="sm" className="w-full" onClick={() => fetchNextPage()} loading={isFetchingNextPage}>
            {t('common.loadMore')}
          </Button>
        </div>
      )}
    </div>
  );
}

function Thread({ conversationId, convo }) {
  const t = useT();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const me = useAuth((s) => s.user);
  const peer = convo?.peer ?? null;
  const startCall = useCallStore((s) => s.startCall);
  const callBusy = useCallStore((s) => s.phase !== 'idle');

  const { data, isPending, isError, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useMessages(conversationId);
  const send = useSendMessage();
  const markRead = useMarkRead();
  const mute = useMuteConversation();
  const muted = Boolean(convo?.muted);

  const [peerTyping, setPeerTyping] = useState(false);
  const bottomRef = useRef(null);
  const typingTimer = useRef(null);

  // Oldest → newest for display (the API returns newest-first across pages).
  const messages = (data?.pages.flatMap((page) => page.messages ?? []) ?? []).slice().reverse();

  // Live socket events for this open thread.
  useEffect(() => {
    const socket = ensureSocket();
    if (!socket) return undefined;

    const onMessage = ({ conversationId: cid, message }) => {
      if (cid === conversationId) {
        prependMessage(queryClient, conversationId, message);
        markRead.mutate(conversationId); // I'm looking at it
      } else {
        queryClient.invalidateQueries({ queryKey: chatKeys.conversations() });
      }
    };
    const onRead = ({ conversationId: cid }) => {
      if (cid === conversationId) markThreadReadInCache(queryClient, conversationId, new Date().toISOString());
    };
    const onTyping = ({ conversationId: cid }) => {
      if (cid !== conversationId) return;
      setPeerTyping(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setPeerTyping(false), 3000);
    };

    socket.on('chat:message', onMessage);
    socket.on('chat:read', onRead);
    socket.on('chat:typing', onTyping);
    return () => {
      socket.off('chat:message', onMessage);
      socket.off('chat:read', onRead);
      socket.off('chat:typing', onTyping);
      clearTimeout(typingTimer.current);
    };
  }, [conversationId, queryClient]);

  // Clear my unread badge when the thread opens / finishes loading.
  useEffect(() => {
    if (conversationId && !isPending) markRead.mutate(conversationId);
  }, [conversationId, isPending]);

  // Keep the newest message in view.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, peerTyping]);

  function onSend(body) {
    if (!peer) return;
    send.mutate({ toUserId: peer.id, body });
  }

  function onTypingSignal() {
    if (!peer) return;
    const socket = ensureSocket();
    socket?.emit('chat:typing', { toUserId: peer.id, conversationId });
  }

  const callTarget = peer ? { id: peer.id, displayName: peer.displayName, avatarUrl: peer.avatarUrl } : null;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-border px-3 py-2.5">
        <button
          type="button"
          onClick={() => navigate('/chat')}
          className="grid h-9 w-9 place-items-center rounded-lg text-ink hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
          aria-label={t('chat.backToList')}
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <Avatar src={peer?.avatarUrl} name={peer?.displayName} size={40} />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-ink">
              {peer?.displayName ?? t('chat.conversation')}
            </span>
            {muted && <BellOff className="h-3.5 w-3.5 text-muted" aria-label={t('chat.muted')} />}
          </div>
          <div className="text-[11px] text-muted">
            {peerTyping ? t('chat.typing') : peer?.age != null ? `${peer.age}` : ''}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => callTarget && startCall(callTarget, 'AUDIO')}
            disabled={!callTarget || callBusy}
            aria-label={t('discovery.call').replace(/^📞\s*/, '')}
            className="grid h-9 w-9 place-items-center rounded-lg text-ink hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
          >
            <Phone className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => callTarget && startCall(callTarget, 'VIDEO')}
            disabled={!callTarget || callBusy}
            aria-label={t('discovery.videoCall').replace(/^🎥\s*/, '')}
            className="grid h-9 w-9 place-items-center rounded-lg text-ink hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
          >
            <Video className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => mute.mutate({ conversationId, muted: !muted })}
            disabled={mute.isPending}
            aria-pressed={muted}
            aria-label={muted ? t('chat.unmute') : t('chat.mute')}
            className="grid h-9 w-9 place-items-center rounded-lg text-ink hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            {muted ? <BellOff className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto bg-surface2/40 px-3 py-3">
        {isPending ? (
          <div className="grid h-full place-items-center">
            <Spinner label="Loading messages" />
          </div>
        ) : isError ? (
          <div role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
            <p>{error?.message || t('chat.threadError')}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
              {t('common.tryAgain')}
            </Button>
          </div>
        ) : (
          <>
            {hasNextPage && (
              <div className="mb-2 text-center">
                <Button variant="outline" size="sm" onClick={() => fetchNextPage()} loading={isFetchingNextPage}>
                  {t('chat.loadOlder')}
                </Button>
              </div>
            )}
            {messages.length === 0 ? (
              <div className="grid h-full place-items-center text-center text-sm text-muted">{t('chat.sayHello')}</div>
            ) : (
              <ul className="space-y-1">
                {messages.map((m, i) => {
                  const mine = m.mine ?? m.senderId === me?.id;
                  const prev = messages[i - 1];
                  const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
                  const grouped = prev && !newDay && (prev.mine ?? prev.senderId === me?.id) === mine;
                  return (
                    <Fragment key={m.id}>
                      {newDay && (
                        <li className="my-3 flex justify-center">
                          <span className="rounded-full bg-surface px-3 py-0.5 text-[11px] font-medium text-muted ring-1 ring-border">
                            {dayLabel(m.createdAt)}
                          </span>
                        </li>
                      )}
                      <MessageBubble message={m} mine={mine} grouped={grouped} />
                    </Fragment>
                  );
                })}
              </ul>
            )}
            {peerTyping && <div className="mt-2 px-1 text-xs text-muted">{t('chat.typing')}</div>}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      <Composer onSend={onSend} onTyping={onTypingSignal} pending={send.isPending} />
    </div>
  );
}

function MessageBubble({ message, mine, grouped }) {
  return (
    <li className={`flex ${mine ? 'justify-end' : 'justify-start'} ${grouped ? 'mt-0.5' : 'mt-2'}`}>
      <div
        className={`max-w-[78%] px-3 py-2 text-sm shadow-sm ${
          mine
            ? 'rounded-2xl rounded-br-md bg-primary text-white'
            : 'rounded-2xl rounded-bl-md bg-surface text-ink ring-1 ring-border'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <div
          className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] ${
            mine ? 'text-white/70' : 'text-muted'
          }`}
        >
          <span>{timeLabel(message.createdAt)}</span>
          {mine &&
            (message.readAt ? (
              <CheckCheck className="h-3.5 w-3.5" aria-label="Read" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-label="Sent" />
            ))}
        </div>
      </div>
    </li>
  );
}

function Composer({ onSend, onTyping, pending }) {
  const t = useT();
  const [text, setText] = useState('');
  const lastTyping = useRef(0);

  function submit() {
    const body = text.trim();
    if (!body || pending) return;
    onSend(body);
    setText('');
  }

  function onKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  function onChange(event) {
    setText(event.target.value);
    const now = Date.now();
    if (now - lastTyping.current > 2000) {
      lastTyping.current = now;
      onTyping();
    }
  }

  return (
    <form
      className="flex items-end gap-2 border-t border-border bg-surface p-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="chat-composer" className="sr-only">
        {t('chat.messageLabel')}
      </label>
      <textarea
        id="chat-composer"
        value={text}
        onChange={onChange}
        onKeyDown={onKeyDown}
        rows={1}
        maxLength={2000}
        placeholder={t('chat.placeholder')}
        className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
      <button
        type="submit"
        disabled={!text.trim() || pending}
        aria-label={t('common.send')}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-white transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
      >
        <Send className="h-5 w-5" />
      </button>
    </form>
  );
}
