import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar, Badge, Button, Card, Skeleton, Spinner, EmptyState } from '@social-platform/ui';
import { useAuth } from '../../stores/auth.js';
import { ensureSocket } from '../../lib/socket.js';
import { useT } from '../../lib/i18n.js';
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
      <div className="mx-auto w-full max-w-4xl space-y-4">
        <div className="flex items-center justify-between">
          <Link to="/app" className="text-sm font-medium text-primary hover:underline">
            {t('common.back')}
          </Link>
          <h1 className="text-lg font-semibold text-ink">{t('nav.messages')}</h1>
        </div>

        <Card className="overflow-hidden">
          <div className="flex h-[70vh] min-h-[420px]">
            <div className={`${listPane} w-full shrink-0 border-r border-gray-100 md:w-80`}>
              <ConversationList
                query={convos}
                conversations={conversations}
                activeId={conversationId}
              />
            </div>
            <div className={`${threadPane} min-w-0 flex-1`}>
              {conversationId ? (
                <Thread conversationId={conversationId} convo={openConvo} />
              ) : (
                <div className="hidden h-full place-items-center p-6 text-center text-sm text-ink opacity-60 md:grid">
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
  const { isPending, isError, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    query;

  if (isPending) {
    return (
      <div className="space-y-2 p-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-16 w-full" />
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
        <EmptyState
          icon={ChatIcon}
          title={t('chat.emptyTitle')}
          message={t('chat.emptyMsg')}
        />
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <ul>
        {conversations.map((c) => (
          <li key={c.id}>
            <Link
              to={`/chat/${c.id}`}
              className={`flex items-center gap-3 border-b border-gray-50 px-3 py-3 transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                c.id === activeId ? 'bg-primary/5' : ''
              }`}
            >
              <Avatar src={c.peer?.avatarUrl} name={c.peer?.displayName} size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1 truncate text-sm font-semibold text-ink">
                    {c.muted && <span aria-hidden="true" title={t('chat.muted')}>🔕</span>}
                    <span className="truncate">{c.peer?.displayName ?? t('chat.someone')}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-ink opacity-50">
                    {timeLabel(c.lastMessageAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-ink opacity-60">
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
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => fetchNextPage()}
            loading={isFetchingNextPage}
          >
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

  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useMessages(conversationId);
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

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-gray-100 px-3 py-2.5">
        <button
          type="button"
          onClick={() => navigate('/chat')}
          className="rounded-lg p-1 text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
          aria-label={t('chat.backToList')}
        >
          ←
        </button>
        <Avatar src={peer?.avatarUrl} name={peer?.displayName} size={36} />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-ink">
              {peer?.displayName ?? t('chat.conversation')}
            </span>
            {muted && <span aria-hidden="true" title={t('chat.muted')}>🔕</span>}
          </div>
          <div className="text-[11px] text-ink opacity-50">
            {peerTyping ? t('chat.typing') : peer?.age != null ? `${peer.age}` : ''}
          </div>
        </div>
        <button
          type="button"
          onClick={() => mute.mutate({ conversationId, muted: !muted })}
          disabled={mute.isPending}
          aria-pressed={muted}
          className="ml-auto rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
        >
          {muted ? t('chat.unmute') : t('chat.mute')}
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-3">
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
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchNextPage()}
                  loading={isFetchingNextPage}
                >
                  {t('chat.loadOlder')}
                </Button>
              </div>
            )}
            {messages.length === 0 ? (
              <div className="grid h-full place-items-center text-center text-sm text-ink opacity-60">
                {t('chat.sayHello')}
              </div>
            ) : (
              <ul className="space-y-2">
                {messages.map((m) => {
                  const mine = m.mine ?? m.senderId === me?.id;
                  return <MessageBubble key={m.id} message={m} mine={mine} />;
                })}
              </ul>
            )}
            {peerTyping && (
              <div className="mt-2 text-xs text-ink opacity-50">{t('chat.typing')}</div>
            )}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      <Composer onSend={onSend} onTyping={onTypingSignal} pending={send.isPending} />
    </div>
  );
}

function MessageBubble({ message, mine }) {
  return (
    <li className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm ${
          mine ? 'bg-primary text-white' : 'bg-gray-100 text-ink'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <div
          className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] ${
            mine ? 'text-white/70' : 'text-ink/50'
          }`}
        >
          <span>{timeLabel(message.createdAt)}</span>
          {mine && <span aria-label={message.readAt ? 'Read' : 'Sent'}>{message.readAt ? '✓✓' : '✓'}</span>}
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
      className="flex items-end gap-2 border-t border-gray-100 p-2"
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
        className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-gray-300 bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
      <Button type="submit" disabled={!text.trim() || pending} loading={pending}>
        {t('common.send')}
      </Button>
    </form>
  );
}
