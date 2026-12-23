import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Admin console data hooks. Everything here is also enforced on the server
// (requireRole('ADMIN')); the UI only mirrors it. A successful mutation
// invalidates the lists it affects so the screen never shows stale state.

export const adminKeys = {
  overview: () => ['admin', 'overview'],
  analytics: (days) => ['admin', 'analytics', days],
  settings: () => ['admin', 'settings'],
  reports: (status, reason) => ['admin', 'reports', status ?? 'OPEN', reason ?? 'ALL'],
  reportStats: () => ['admin', 'reports', 'stats'],
  users: (filters) => ['admin', 'users', filters],
  withdrawals: (status) => ['admin', 'withdrawals', status ?? 'ALL'],
  hostApplications: () => ['admin', 'host-applications'],
};

const qs = (params) => {
  const entries = Object.entries(params).filter(([, v]) => v != null && v !== '');
  return entries.length ? `?${new URLSearchParams(entries).toString()}` : '';
};

export function useOverview() {
  return useQuery({ queryKey: adminKeys.overview(), queryFn: () => api.get('/admin/overview') });
}

export function useAnalytics(days = 30) {
  return useQuery({
    queryKey: adminKeys.analytics(days),
    queryFn: () => api.get(`/admin/analytics?days=${days}`),
  });
}

export function useSettings() {
  return useQuery({ queryKey: adminKeys.settings(), queryFn: () => api.get('/admin/settings') });
}

export function useUpdateSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value }) => api.patch('/admin/settings', { key, value }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.settings() }),
  });
}

export function useReports(status = 'OPEN', reason) {
  return useInfiniteQuery({
    queryKey: adminKeys.reports(status, reason),
    queryFn: ({ pageParam }) =>
      api.get(`/admin/reports${qs({ status, reason, cursor: pageParam })}`),
    initialPageParam: null,
    getNextPageParam: (last) => last?.nextCursor ?? undefined,
  });
}

export function useReportStats() {
  return useQuery({ queryKey: adminKeys.reportStats(), queryFn: () => api.get('/admin/reports/stats') });
}

export function useResolveReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, suspendReported }) =>
      api.post(`/admin/reports/${id}/resolve`, { status, suspendReported }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'reports'] });
      queryClient.invalidateQueries({ queryKey: adminKeys.overview() });
    },
  });
}

export function useUsers(filters = {}) {
  return useInfiniteQuery({
    queryKey: adminKeys.users(filters),
    queryFn: ({ pageParam }) => api.get(`/admin/users${qs({ ...filters, cursor: pageParam })}`),
    initialPageParam: null,
    getNextPageParam: (last) => last?.nextCursor ?? undefined,
  });
}

export function useSetUserStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }) => api.patch(`/admin/users/${id}/status`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

export function useAdminWithdrawals(status) {
  return useInfiniteQuery({
    queryKey: adminKeys.withdrawals(status),
    queryFn: ({ pageParam }) =>
      api.get(`/payouts/admin/withdrawals${qs({ status, cursor: pageParam })}`),
    initialPageParam: null,
    getNextPageParam: (last) => last?.nextCursor ?? undefined,
  });
}

export function useHostApplications() {
  return useInfiniteQuery({
    queryKey: adminKeys.hostApplications(),
    queryFn: ({ pageParam }) => api.get(`/admin/host-applications${qs({ cursor: pageParam })}`),
    initialPageParam: null,
    getNextPageParam: (last) => last?.nextCursor ?? undefined,
  });
}

export function useDecideHostApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, decision }) =>
      api.post(`/admin/host-applications/${userId}/decide`, { decision }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.hostApplications() });
      queryClient.invalidateQueries({ queryKey: adminKeys.overview() });
    },
  });
}

export function useDecideWithdrawal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approve, note }) =>
      api.post(`/payouts/admin/withdrawals/${id}/decide`, { approve, note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'withdrawals'] });
      queryClient.invalidateQueries({ queryKey: adminKeys.overview() });
    },
  });
}
