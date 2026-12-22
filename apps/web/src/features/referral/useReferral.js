import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// The signed-in user's own invite code + stats (GET /referral →
// { code, totalReferrals, totalEarnedMinor }).
export function useReferral() {
  return useQuery({ queryKey: ['referral'], queryFn: () => api.get('/referral') });
}
