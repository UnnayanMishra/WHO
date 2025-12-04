/**
 * Users Management hook
 * Encapsulates business logic: filters, sorting, pagination, and data fetching
 */
import { useCallback, useMemo, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { userService } from '../services/user.service';
import { User, UserFilters, UserSortableField } from '../types/user.types';
import { QueryParams, PaginatedResponse } from '@core/types';
import { useDebounce } from '@hooks/useDebounce';

/**
 * React Query key factory for users
 */
const usersKeys = {
    all: (params: QueryParams & { filters?: UserFilters }) => ['users', params] as const,
};

/**
 * Hook return type
 */
interface UseUsersManagementReturn {
    users: User[];
    totalCount: number;
    page: number;
    pageSize: number;
    loading: boolean;
    error: unknown;
    filters: UserFilters;
    sortBy: UserSortableField | null;
    sortOrder: 'asc' | 'desc';
    setPage: (page: number) => void;
    setPageSize: (size: number) => void;
    setFilters: (next: UserFilters) => void;
    clearFilters: () => void;
    setSort: (field: UserSortableField) => void;
}

/**
 * Business logic to manage Users list with search and sorting
 */
export function useUsersManagement(): UseUsersManagementReturn {
    const [page, setPage] = useState<number>(1); // 1-based to match API
    const [pageSize, setPageSize] = useState<number>(10);
    const [filters, setFilters] = useState<UserFilters>({});
    const [sortBy, setSortBy] = useState<UserSortableField | null>(null);
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

    // Debounce search query to avoid excessive API calls
    const debouncedSearchQuery = useDebounce(filters.query, 500);

    const queryParams: QueryParams = useMemo(() => {
        return {
            pageNumber: page, // Already 1-based
            pageSize,
            sortBy: sortBy ?? undefined,
            sortOrder: sortBy ? sortOrder : undefined,
            // Use debounced search query across firstName, lastName, and role
            search: debouncedSearchQuery || undefined,
            // Include role filter if specified
            filters: filters.role ? { role: filters.role } : undefined,
        };
    }, [page, pageSize, debouncedSearchQuery, filters.role, sortBy, sortOrder]);

    const { data, isLoading, error } = useQuery({
        queryKey: usersKeys.all(queryParams),
        queryFn: async (): Promise<PaginatedResponse<User>> => {
            const resp = await userService.getAll(queryParams);
            return resp;
        },
        placeholderData: keepPreviousData,
    });

    const clearFilters = useCallback(() => {
        setFilters({});
        setPage(1); // Reset to page 1 (1-based)
        setSortBy(null);
        setSortOrder('asc');
    }, []);

    // Reset to first page when filters change
    const handleSetFilters = useCallback((next: UserFilters) => {
        setFilters(next);
        setPage(1); // Reset to page 1 (1-based)
    }, []);

    const setSort = useCallback(
        (field: UserSortableField) => {
            if (sortBy === field) {
                setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
            } else {
                setSortBy(field);
                setSortOrder('asc');
            }
            setPage(1); // Reset to page 1 (1-based)
        },
        [sortBy]
    );

    return {
        users: data?.items ?? [],
        totalCount: data?.totalCount ?? 0,
        page,
        pageSize,
        loading: isLoading,
        error,
        filters,
        sortBy,
        sortOrder,
        setPage,
        setPageSize,
        setFilters: handleSetFilters,
        clearFilters,
        setSort,
    };
}


