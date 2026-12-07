import { QueryClient } from '@tanstack/react-query';

/**
 * TanStack Query, tuned for data that lives on this device rather than on a server:
 * - `networkMode: 'always'`: by default queries pause while the browser is offline, which
 *   would freeze an offline-first app for no reason.
 * - `staleTime: Infinity`: nothing changes the data behind our back (one tab, no server yet),
 *   so we never refetch on a timer or on focus; every write invalidates what it changed.
 * - `retry: false`: a failed IndexedDB read won't succeed by trying again a moment later.
 * - `gcTime: Infinity`: the cache is where every screen reads from, so a collection no screen
 *   is showing must stay; dropped, the next screen to read it would suspend and go blank.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { networkMode: 'always', staleTime: Infinity, gcTime: Infinity, retry: false },
      mutations: { networkMode: 'always' },
    },
  });
}
