/**
 * Custom hooks for user operations
 */
import { useQuery } from '@tanstack/react-query';
import { userService, SearchUser } from '../services/user.service';

/**
 * Query keys for user queries
 */
export const userQueryKeys = {
  search: (query: string) => ['users', 'search', query] as const,
};

/**
 * Hook to search users
 * @param searchQuery - Search query string
 * @param enabled - Whether the query should be enabled
 * @returns Query object with users data
 */
export const useSearchUsers = (searchQuery: string, enabled: boolean = true) => {
  return useQuery<SearchUser[], Error>({
    queryKey: userQueryKeys.search(searchQuery),
    queryFn: () => userService.searchUsers(searchQuery),
    enabled: enabled && searchQuery.trim().length > 0,
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 5 * 60 * 1000, // 5 minutes (formerly cacheTime)
  });
};

