import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Host earnings + withdrawals data hooks. The server is authoritative for all
// money; a successful withdrawal request invalidates both the summary and the
// history so the reserved funds and the new PENDING row show immediately.

export const earningsKeys = {
  summary: () => ['earnings', 'summary'],
  timeline: (days) => ['earnings', 'timeline', days],
  withdrawals: () => ['earnings', 'withdrawals'],
};

export function useEarnings() {
  return useQuery({
    queryKey: earningsKeys.summary(),
    queryFn: () => api.get('/payouts/earnings'),
  });
}

// Daily earnings over a trailing window (calls vs gifts), for the dashboard chart.
export function useEarningsTimeline(days) {
  return useQuery({
    queryKey: earningsKeys.timeline(days),
    queryFn: () => api.get(`/payouts/earnings/timeline?days=${days}`),
  });
}

export function useWithdrawals() {
  return useInfiniteQuery({
    queryKey: earningsKeys.withdrawals(),
    queryFn: ({ pageParam }) =>
      api.get(`/payouts/withdrawals${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
  });
}

export function useRequestWithdrawal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ amountMinor, note }) => api.post('/payouts/withdrawals', { amountMinor, note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: earningsKeys.summary() });
      queryClient.invalidateQueries({ queryKey: earningsKeys.withdrawals() });
    },
  });
}
