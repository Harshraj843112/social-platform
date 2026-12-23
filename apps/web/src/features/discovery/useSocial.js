import { useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Social-graph data hooks (likes / matches / block / report) shared by the
// discovery grid and the matches page. Mutations invalidate the lists they
// affect so the UI stays in step with the server (the source of truth).

export const matchKeys = { list: () => ['social', 'matches'] };

export function useLike() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetUserId) => api.post('/social/likes', { targetUserId }),
    onSuccess: (res) => {
      // A new mutual match should appear on the matches page.
      if (res?.match) queryClient.invalidateQueries({ queryKey: matchKeys.list() });
    },
  });
}

export function useBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetUserId) => api.post('/social/blocks', { targetUserId }),
    onSuccess: () => {
      // A blocked user must drop out of discovery and matches immediately.
      queryClient.invalidateQueries({ queryKey: ['discovery'] });
      queryClient.invalidateQueries({ queryKey: matchKeys.list() });
    },
  });
}

export function useUnmatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetUserId) => api.del(`/social/matches/${encodeURIComponent(targetUserId)}`),
    onSuccess: () => {
      // The pair is no longer a match, so refresh the matches list.
      queryClient.invalidateQueries({ queryKey: matchKeys.list() });
    },
  });
}

export function useReport() {
  return useMutation({
    mutationFn: ({ targetUserId, reason, note }) =>
      api.post('/social/reports', { targetUserId, reason, note }),
  });
}

export function useMatches() {
  return useInfiniteQuery({
    queryKey: matchKeys.list(),
    queryFn: ({ pageParam }) =>
      api.get(`/social/matches${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
  });
}
