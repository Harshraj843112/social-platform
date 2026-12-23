import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Host verification + availability hooks. The server owns the decision: applying
// moves the profile to PENDING, an admin verifies/rejects, and only a verified
// host can toggle availability.

export function useHostStatus() {
  return useQuery({ queryKey: ['host'], queryFn: () => api.get('/profile/host') });
}

export function useApplyForHost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/profile/host/apply'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['host'] }),
  });
}

export function useSetAvailability() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (isAvailable) => api.patch('/profile/host/availability', { isAvailable }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['host'] }),
  });
}
