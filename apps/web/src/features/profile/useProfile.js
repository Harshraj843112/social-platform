import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Data hooks for the signed-in user's own profile. Everything is scoped to the
// authed user on the server (IDOR-safe), so no id is ever passed from the client.
export const profileKeys = {
  me: () => ['profile', 'me'],
};

export function useMyProfile() {
  return useQuery({
    queryKey: profileKeys.me(),
    queryFn: () => api.get('/profile/me'),
    retry: false, // a 404 (no profile yet) is a real state, not worth retrying
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.patch('/profile/me', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKeys.me() }),
  });
}

// Self-service account deletion (soft delete on the server). The caller clears
// the local session and redirects once this resolves.
export function useDeleteAccount() {
  return useMutation({
    mutationFn: () => api.del('/profile/me'),
  });
}
