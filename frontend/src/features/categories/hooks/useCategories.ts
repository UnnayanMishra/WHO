/**
 * Custom hooks for category operations
 */
import { useQuery } from '@tanstack/react-query';
import { categoryService, Category } from '../services/category.service';

/**
 * Query keys for category queries
 */
export const categoryQueryKeys = {
  all: ['categories'] as const,
  active: () => [...categoryQueryKeys.all, 'active'] as const,
};

/**
 * Hook to fetch all active categories
 * @returns Query object with active categories data
 */
export const useActiveCategories = () => {
  return useQuery<Category[], Error>({
    queryKey: categoryQueryKeys.active(),
    queryFn: () => categoryService.getActiveCategories(),
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
};

