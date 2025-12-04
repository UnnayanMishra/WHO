/**
 * Custom hook for managing project search and filter state
 * 
 * Features:
 * - Manages search text, status filter, and category filter state
 * - Persists filter state to sessionStorage
 * - Provides handlers for updating filters
 * - Exposes computed values for active filters
 * 
 * @summary Hook for managing project search and filter functionality with session persistence
 */
import { useState, useEffect, useCallback } from 'react';

/**
 * Filter state interface
 */
interface FilterState {
  searchText: string;
  status: string | 'All';
  categoryId: string | 'All';
}

/**
 * Session storage key for filter persistence
 */
const STORAGE_KEY = 'projects_search_filter_state';

/**
 * Default filter state
 */
const DEFAULT_STATE: FilterState = {
  searchText: '',
  status: 'All',
  categoryId: 'All',
};

/**
 * Hook return type
 */
export interface UseProjectsSearchAndFilterReturn {
  /**
   * Current search text
   */
  searchText: string;
  /**
   * Current status filter value
   */
  status: string | 'All';
  /**
   * Current category filter value
   */
  categoryId: string | 'All';
  /**
   * Handler to update search text
   */
  setSearchText: (text: string) => void;
  /**
   * Handler to update status filter
   */
  setStatus: (status: string | 'All') => void;
  /**
   * Handler to update category filter
   */
  setCategoryId: (categoryId: string | 'All') => void;
  /**
   * Handler to clear all filters
   */
  clearFilters: () => void;
  /**
   * Whether any filters are active
   */
  hasActiveFilters: boolean;
  /**
   * Query parameters for API call
   */
  queryParams: {
    search?: string;
    status?: string;
    category_id?: string;
  };
}

/**
 * Custom hook for managing project search and filter state
 * Persists state to sessionStorage for session persistence
 * 
 * @returns Filter state and handlers
 */
export const useProjectsSearchAndFilter = (): UseProjectsSearchAndFilterReturn => {
  /**
   * Initialize state from sessionStorage or defaults
   */
  const [state, setState] = useState<FilterState>(() => {
    try {
      const stored = sessionStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as FilterState;
        return {
          searchText: parsed.searchText || DEFAULT_STATE.searchText,
          status: parsed.status || DEFAULT_STATE.status,
          categoryId: parsed.categoryId || DEFAULT_STATE.categoryId,
        };
      }
    } catch (error) {
      // Failed to load from sessionStorage, use defaults
    }
    return DEFAULT_STATE;
  });

  /**
   * Save state to sessionStorage whenever it changes
   */
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // Failed to save to sessionStorage, continue silently
    }
  }, [state]);

  /**
   * Update search text
   */
  const setSearchText = useCallback((text: string) => {
    setState((prev) => ({ ...prev, searchText: text }));
  }, []);

  /**
   * Update status filter
   */
  const setStatus = useCallback((status: string | 'All') => {
    setState((prev) => ({ ...prev, status }));
  }, []);

  /**
   * Update category filter
   */
  const setCategoryId = useCallback((categoryId: string | 'All') => {
    setState((prev) => ({ ...prev, categoryId }));
  }, []);

  /**
   * Clear all filters
   */
  const clearFilters = useCallback(() => {
    setState(DEFAULT_STATE);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      // Failed to clear from sessionStorage, continue silently
    }
  }, []);

  /**
   * Check if any filters are active
   */
  const hasActiveFilters = Boolean(
    state.searchText.trim() ||
    state.status !== 'All' ||
    state.categoryId !== 'All'
  );

  /**
   * Build query parameters for API call
   */
  const queryParams: {
    search?: string;
    status?: string;
    category_id?: string;
  } = {};

  if (state.searchText.trim()) {
    queryParams.search = state.searchText.trim();
  }

  if (state.status !== 'All') {
    // Map status display values to API values (lowercase with underscores)
    const statusMap: Record<string, string> = {
      'New': 'new',
      'In Progress': 'in_progress',
      'Completed': 'completed',
    };
    queryParams.status = statusMap[state.status] || state.status.toLowerCase();
  }

  if (state.categoryId !== 'All') {
    queryParams.category_id = state.categoryId;
  }

  return {
    searchText: state.searchText,
    status: state.status,
    categoryId: state.categoryId,
    setSearchText,
    setStatus,
    setCategoryId,
    clearFilters,
    hasActiveFilters,
    queryParams,
  };
};
