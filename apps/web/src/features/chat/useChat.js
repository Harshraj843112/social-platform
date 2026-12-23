import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Chat data hooks (inbox / thread / send / mark-read). Cursor-paginated like
// discovery and matches. The server is the source of truth; mutations and live
// socket events (wired in ChatPage) update the caches through the helpers below.

export const chatKeys = {
  conversations: () => ['chat', 'conversations'],
  messages: (conversationId) => ['chat', 'messages', conversationId],
};

export function useConversations() {
  return useInfiniteQuery({
    queryKey: chatKeys.conversations(),
    queryFn: ({ pageParam }) =>
      api.get(`/chat/conversations${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
  });
}

export function useMessages(conversationId) {
  return useInfiniteQuery({
    queryKey: chatKeys.messages(conversationId),
    queryFn: ({ pageParam }) =>
      api.get(
        `/chat/conversations/${conversationId}/messages${
          pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''
        }`,
      ),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    enabled: Boolean(conversationId),
  });
}

/**
 * Prepend a message to a thread's cache. Messages come newest-first within a
 * page, and a brand-new message is the newest of all, so it goes at the front of
 * the first page. De-duplicated by id so a socket echo + a refetch never doubles.
 */
export function prependMessage(queryClient, conversationId, message) {
  queryClient.setQueryData(chatKeys.messages(conversationId), (old) => {
    if (!old) return old; // thread not open/loaded — it will fetch fresh
    const exists = old.pages.some((page) => page.messages.some((m) => m.id === message.id));
    if (exists) return old;
    const [first, ...rest] = old.pages;
    const firstPage = first ?? { messages: [], nextCursor: null };
    return {
      ...old,
      pages: [{ ...firstPage, messages: [message, ...firstPage.messages] }, ...rest],
    };
  });
}

/** Mark every message I sent in a thread as read (used on a chat:read receipt). */
export function markThreadReadInCache(queryClient, conversationId, readAt) {
  queryClient.setQueryData(chatKeys.messages(conversationId), (old) => {
    if (!old) return old;
    return {
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        messages: page.messages.map((m) => (m.mine && !m.readAt ? { ...m, readAt } : m)),
      })),
    };
  });
}

export function useSendMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ toUserId, body }) => api.post('/chat/messages', { toUserId, body }),
    onSuccess: (res) => {
      // The server does not echo my own message back over the socket, so add it
      // here; then refresh the inbox so its preview/order updates.
      prependMessage(queryClient, res.conversationId, res.message);
      queryClient.invalidateQueries({ queryKey: chatKeys.conversations() });
    },
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId) => api.post(`/chat/conversations/${conversationId}/read`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chatKeys.conversations() }),
  });
}

// Mute / unmute a conversation for me only (silences my alerts; delivery and the
// other person are unaffected). Refreshes the inbox so the muted indicator updates.
export function useMuteConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, muted }) =>
      api.patch(`/chat/conversations/${conversationId}/mute`, { muted }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chatKeys.conversations() }),
  });
}
