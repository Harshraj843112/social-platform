import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Data hooks for the signed-in user's own support tickets. Everything is scoped
// to the authed user on the server (IDOR-safe); no id is passed from the client.
const supportKeys = {
  mine: () => ['support', 'mine'],
};

function qs(params) {
  const entries = Object.entries(params).filter(([, v]) => v != null && v !== '');
  return entries.length ? `?${new URLSearchParams(entries).toString()}` : '';
}

export function useMyTickets() {
  return useInfiniteQuery({
    queryKey: supportKeys.mine(),
    queryFn: ({ pageParam }) => api.get(`/support${qs({ cursor: pageParam })}`),
    initialPageParam: null,
    getNextPageParam: (last) => last?.nextCursor ?? undefined,
  });
}

export function useCreateTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/support', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKeys.mine() }),
  });
}
