import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Virtual-gift data hooks. Sending a gift spends PURCHASED coins, so a success
// invalidates the wallet cache to refresh the balance everywhere it is shown.

export const giftKeys = {
  catalog: () => ['gifts', 'catalog'],
};

export function useGiftCatalog() {
  return useQuery({
    queryKey: giftKeys.catalog(),
    queryFn: () => api.get('/gifts/catalog'),
    staleTime: 5 * 60 * 1000, // the catalog rarely changes within a session
  });
}

export function useSendGift() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ recipientId, giftCode }) => api.post('/gifts', { recipientId, giftCode }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wallet'] }),
  });
}
