import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// The signed-in user's call history, keyset-paginated over GET /calls/history so
// a long history never loads at once. The server owns the per-row money figure
// (what this user paid, or earned as a host) and the counterpart's public fields.

export const callHistoryKeys = {
  list: () => ['calls', 'history'],
};

export function useCallHistory() {
  return useInfiniteQuery({
    queryKey: callHistoryKeys.list(),
    queryFn: ({ pageParam }) =>
      api.get(`/calls/history${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
  });
}
