import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Premium data hooks. The server owns the money: buying premium spends the user's
// own coins (mock billing). The purchase sends a fresh idempotency key so a
// retried click can never charge twice, and on success we refresh both the
// premium status and the wallet balance.

export function usePremium() {
  return useQuery({ queryKey: ['premium'], queryFn: () => api.get('/premium') });
}

export function usePurchasePremium() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/premium/purchase', { idempotencyKey: crypto.randomUUID() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['premium'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
    },
  });
}
