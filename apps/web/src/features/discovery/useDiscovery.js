import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Discovery browse data hook. Cursor-paginated (keyset) over GET /discovery so a
// wide catalogue never loads at once; the server owns filtering and the public
// shape (age, never DOB). Empty filter fields are dropped so the server applies
// its defaults (adult age range, default page size).

export const discoveryKeys = {
  list: (filters) => ['discovery', 'list', filters],
};

function buildQuery(filters, cursor) {
  const params = new URLSearchParams();
  if (filters.ageMin) params.set('ageMin', String(filters.ageMin));
  if (filters.ageMax) params.set('ageMax', String(filters.ageMax));
  if (filters.gender) params.set('gender', filters.gender.trim());
  if (filters.city) params.set('city', filters.city.trim());
  if (filters.languages) params.set('languages', filters.languages.trim()); // CSV; server splits
  if (filters.interests) params.set('interests', filters.interests.trim());
  if (filters.onlineOnly) params.set('onlineOnly', 'true');
  if (cursor) params.set('cursor', cursor);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function useDiscovery(filters) {
  return useInfiniteQuery({
    queryKey: discoveryKeys.list(filters),
    queryFn: ({ pageParam }) => api.get(`/discovery${buildQuery(filters, pageParam)}`),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
  });
}
