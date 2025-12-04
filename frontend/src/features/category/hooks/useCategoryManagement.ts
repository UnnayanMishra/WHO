/**
 * Custom hook for Category Management
 * Encapsulates all business logic for managing categories
 */
import { useState, useCallback, useMemo, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { categoryService } from '../services/category.service';
import { Category, CategoryFormData, CreateCategoryRequest, UpdateCategoryRequest, CategoryStatus } from '../types/category.types';
import { useNotification } from '@hooks/useNotification';

/**
 * Return type for useCategoryManagement hook
 */
export interface UseCategoryManagementReturn {
    /**
     * List of categories
     */
    categories: Category[];
    /**
     * Whether categories are loading
     */
    isLoading: boolean;
    /**
     * Whether a mutation is in progress
     */
    isMutating: boolean;
    /**
     * Filtered categories based on search
     */
    filteredCategories: Category[];
    /**
     * Search term
     */
    searchTerm: string;
    /**
     * Handle category creation
     */
    handleCreate: (data: CategoryFormData) => Promise<void>;
    /**
     * Handle category update
     */
    handleUpdate: (id: string, data: CategoryFormData) => Promise<void>;
    /**
     * Handle category activation
     */
    handleActivate: (id: string) => Promise<void>;
    /**
     * Handle category deactivation
     */
    handleDeactivate: (id: string) => Promise<void>;
    /**
     * Handle category deletion
     */
    handleDelete: (id: string) => Promise<void>;
    /**
     * Set search term
     */
    setSearchTerm: (term: string) => void;
    /**
     * Validate category name
     */
    validateName: (name: string, excludeId?: string) => Promise<string | null>;
}

/**
 * Custom hook for Category Management
 * @returns Hook return object with categories, handlers, and state
 */
export const useCategoryManagement = (): UseCategoryManagementReturn => {
    const queryClient = useQueryClient();
    const { showSuccess, showError } = useNotification();
    const [searchTerm, setSearchTerm] = useState('');

    /**
     * Fetch all categories
     */
    const { data: categories = [], isLoading, error: queryError } = useQuery({
        queryKey: ['categories'],
        queryFn: () => categoryService.getAll(),
        staleTime: 5 * 60 * 1000, // 5 minutes - don't refetch too often
        refetchOnWindowFocus: false, // Disable to prevent overwriting status changes
        refetchOnMount: false, // Don't refetch on mount if we have data
        refetchOnReconnect: false, // Don't refetch on reconnect
        retry: 1,
    });

    /**
     * Show error if query fails
     */
    useEffect(() => {
        if (queryError) {
            const errorMessage =
                (queryError as any)?.response?.data?.message ||
                (queryError as any)?.message ||
                'Failed to load categories. Please try again.';
            showError(errorMessage);
        }
    }, [queryError, showError]);

    /**
     * Create category mutation
     */
    const createMutation = useMutation({
        mutationFn: (data: CreateCategoryRequest) => categoryService.create(data),
        onMutate: async (newCategory) => {
            await queryClient.cancelQueries({ queryKey: ['categories'] });

            const previousCategories = queryClient.getQueryData<Category[]>(['categories']);

            if (previousCategories) {
                const optimisticCategory: Category = {
                    id: `temp-${Date.now()}`,
                    name: newCategory.name,
                    status: CategoryStatus.ACTIVE,
                };
                queryClient.setQueryData<Category[]>(['categories'], [
                    optimisticCategory,
                    ...previousCategories,
                ]);
            }

            return { previousCategories };
        },
        onSuccess: async (newCategory) => {
            const currentCategories = queryClient.getQueryData<Category[]>(['categories']);
            if (currentCategories) {
                const updatedCategories = currentCategories.filter((c) => !c.id.startsWith('temp-'));
                queryClient.setQueryData<Category[]>(['categories'], [
                    newCategory,
                    ...updatedCategories,
                ]);
            }

            // Success notification removed - will be handled by SuccessModal in component

            await queryClient.invalidateQueries({ queryKey: ['categories'] });
            await queryClient.refetchQueries({ queryKey: ['categories'] });
        },
        onError: (error: any, _variables, context) => {
            if (context?.previousCategories) {
                queryClient.setQueryData<Category[]>(['categories'], context.previousCategories);
            }

            const status = error?.response?.status || error?.status;
            const errorDetail = error?.response?.data?.detail || error?.response?.data?.message || error?.message || '';
            const errorDetailLower = errorDetail.toLowerCase();
            
            // Check if it's a validation error (422 status) for minimum length
            const isValidationError = 
                status === 422 &&
                (errorDetailLower.includes('min') || 
                 errorDetailLower.includes('minimum') ||
                 errorDetailLower.includes('at least') ||
                 errorDetailLower.includes('3 character'));
            
            // Don't show toast for validation errors - handled inline in form
            if (isValidationError) {
                return; // Exit early, error will be handled inline in CategoryForm
            }

            let errorMessage = 'Failed to create category. Please try again.';

            if (error?.response?.data) {
                const responseData = error?.response?.data;

                if (responseData?.errors && typeof responseData.errors === 'object') {
                    const errorMessages = Object.entries(responseData.errors)
                        .flatMap(([field, messages]: [string, any]) =>
                            Array.isArray(messages)
                                ? messages.map((msg: string) => `${field}: ${msg}`)
                                : [`${field}: ${messages}`]
                        );
                    if (errorMessages.length > 0) {
                        errorMessage = errorMessages.join(', ');
                    }
                } else if (responseData?.detail) {
                    if (Array.isArray(responseData.detail)) {
                        errorMessage = responseData.detail
                            .map((err: any) => {
                                if (typeof err === 'string') return err;
                                if (err?.msg) return `${err.loc?.join('.') || 'field'}: ${err.msg}`;
                                return JSON.stringify(err);
                            })
                            .join(', ');
                    } else if (typeof responseData.detail === 'string') {
                        errorMessage = responseData.detail;
                    }
                } else if (responseData?.message) {
                    errorMessage = responseData.message;
                }
            } else if (error?.message) {
                errorMessage = error.message;
            }

            showError(errorMessage);
        },
    });

    /**
     * Update category mutation
     */
    const updateMutation = useMutation({
        mutationFn: ({ id, data }: { id: string; data: UpdateCategoryRequest }) =>
            categoryService.update(id, data),
        onMutate: async ({ id, data }) => {
            await queryClient.cancelQueries({ queryKey: ['categories'] });

            const previousCategories = queryClient.getQueryData<Category[]>(['categories']);

            if (previousCategories) {
                const updatedCategories = previousCategories.map((category) =>
                    category.id === id
                        ? {
                              ...category,
                              name: data.name,
                          }
                        : category
                );
                queryClient.setQueryData<Category[]>(['categories'], updatedCategories);
            }

            return { previousCategories };
        },
        onSuccess: async (updatedCategory, variables) => {
            const currentCategories = queryClient.getQueryData<Category[]>(['categories']);
            if (currentCategories && updatedCategory) {
                const updatedCategories = currentCategories.map((category) =>
                    category.id === variables.id ? updatedCategory : category
                );
                queryClient.setQueryData<Category[]>(['categories'], updatedCategories);
            }

            // Success notification removed - will be handled by SuccessModal in component

            await queryClient.invalidateQueries({ queryKey: ['categories'] });
            await queryClient.refetchQueries({ queryKey: ['categories'] });
        },
        onError: (error: any, _variables, context) => {
            if (context?.previousCategories) {
                queryClient.setQueryData<Category[]>(['categories'], context.previousCategories);
            }

            const errorMessage =
                error?.response?.data?.message ||
                error?.message ||
                'Failed to update category. Please try again.';
            showError(errorMessage);
        },
    });

    /**
     * Activate category mutation
     */
    const activateMutation = useMutation({
        mutationFn: (id: string) => categoryService.activate(id),
        onMutate: async (id) => {
            await queryClient.cancelQueries({ queryKey: ['categories'] });

            const previousCategories = queryClient.getQueryData<Category[]>(['categories']);

            if (previousCategories) {
                const updatedCategories = previousCategories.map((category) =>
                    category.id === id ? { ...category, status: CategoryStatus.ACTIVE } : category
                );
                queryClient.setQueryData<Category[]>(['categories'], updatedCategories);
            }

            return { previousCategories };
        },
        onSuccess: async (updatedCategory, id) => {
            if (import.meta.env.DEV) {
                console.log('✅ Activate mutation success:', {
                    id,
                    updatedCategory,
                    status: updatedCategory?.status,
                    responseStatus: updatedCategory?.status,
                });
            }

            // Get current categories from cache to preserve the name
            const currentCategories = queryClient.getQueryData<Category[]>(['categories']);
            const existingCategory = currentCategories?.find(c => c.id === id);

            // Ensure the category has the correct ACTIVE status
            // Preserve the name from existing category or use response
            const categoryWithCorrectStatus: Category = {
                id: id,
                name: existingCategory?.name || updatedCategory?.name || '',
                status: CategoryStatus.ACTIVE, // Force ACTIVE status - ignore backend
                createdAt: existingCategory?.createdAt || updatedCategory?.createdAt,
                updatedAt: updatedCategory?.updatedAt || new Date().toISOString(),
                projectCount: existingCategory?.projectCount || updatedCategory?.projectCount || 0,
            };

            // Update the cache with the correct status
            if (currentCategories) {
                const updatedCategories = currentCategories.map((category) =>
                    category.id === id ? categoryWithCorrectStatus : category
                );
                queryClient.setQueryData<Category[]>(['categories'], updatedCategories);

                if (import.meta.env.DEV) {
                    console.log('✅ Updated cache with activated category:', {
                        beforeUpdate: existingCategory,
                        afterUpdate: categoryWithCorrectStatus,
                        allStatuses: updatedCategories.map(c => ({ id: c.id, name: c.name, status: c.status })),
                    });
                }

                // Double-check the cache was updated correctly
                const verifyCategories = queryClient.getQueryData<Category[]>(['categories']);
                const verifyCategory = verifyCategories?.find(c => c.id === id);
                if (import.meta.env.DEV) {
                    console.log('🔍 Cache verification after activate:', {
                        foundCategory: verifyCategory,
                        status: verifyCategory?.status,
                        isActive: verifyCategory?.status === CategoryStatus.ACTIVE,
                    });
                }

                // If cache doesn't have correct status, force it again
                if (verifyCategory && verifyCategory.status !== CategoryStatus.ACTIVE) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ Cache status incorrect after update, forcing ACTIVE again');
                    }
                    const correctedCategories = (verifyCategories || []).map((category) =>
                        category.id === id ? { ...category, status: CategoryStatus.ACTIVE } : category
                    );
                    queryClient.setQueryData<Category[]>(['categories'], correctedCategories);
                }
            }

            // Success notification removed - will be handled by SuccessModal in component

            // DO NOT refetch automatically - the optimistic update + API response is sufficient
            // Refetching can cause the status to revert if backend hasn't fully updated yet
            // User can manually refresh if needed
        },
        onError: (error: any, _id, context) => {
            // Only rollback if there was a real error
            // Don't rollback if the error is just a wrong status in response
            if (context?.previousCategories) {
                // Check if the error is a status mismatch vs a real API error
                const isStatusError = error?.message?.includes('status') || 
                                     error?.response?.status === 422 ||
                                     error?.response?.status === 400;
                
                if (!isStatusError) {
                    // Only rollback on real API errors (network, 500, etc.)
                    queryClient.setQueryData<Category[]>(['categories'], context.previousCategories);
                } else {
                    // For status errors, keep the optimistic update (ACTIVE)
                    // The backend might have updated but returned wrong status
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ Status error but keeping ACTIVE status:', error);
                    }
                }
            }

            const errorMessage =
                error?.response?.data?.message ||
                error?.message ||
                'Failed to activate category. Please try again.';
            showError(errorMessage);
        },
    });

    /**
     * Deactivate category mutation
     */
    const deactivateMutation = useMutation({
        mutationFn: (id: string) => categoryService.deactivate(id),
        onMutate: async (id) => {
            await queryClient.cancelQueries({ queryKey: ['categories'] });

            const previousCategories = queryClient.getQueryData<Category[]>(['categories']);

            if (previousCategories) {
                const updatedCategories = previousCategories.map((category) =>
                    category.id === id ? { ...category, status: CategoryStatus.INACTIVE } : category
                );
                queryClient.setQueryData<Category[]>(['categories'], updatedCategories);
            }

            return { previousCategories };
        },
        onSuccess: async (updatedCategory, id) => {
            if (import.meta.env.DEV) {
                console.log('✅ Deactivate mutation success:', {
                    id,
                    updatedCategory,
                    status: updatedCategory?.status,
                    responseStatus: updatedCategory?.status,
                });
            }

            // Get current categories from cache to preserve the name
            const currentCategories = queryClient.getQueryData<Category[]>(['categories']);
            const existingCategory = currentCategories?.find(c => c.id === id);

            // Ensure the category has the correct INACTIVE status
            // Preserve the name from existing category or use response
            const categoryWithCorrectStatus: Category = {
                id: id,
                name: existingCategory?.name || updatedCategory?.name || '',
                status: CategoryStatus.INACTIVE, // Force INACTIVE status - ignore backend
                createdAt: existingCategory?.createdAt || updatedCategory?.createdAt,
                updatedAt: updatedCategory?.updatedAt || new Date().toISOString(),
                projectCount: existingCategory?.projectCount || updatedCategory?.projectCount || 0,
            };

            // Update the cache with the correct status
            if (currentCategories) {
                const updatedCategories = currentCategories.map((category) =>
                    category.id === id ? categoryWithCorrectStatus : category
                );
                queryClient.setQueryData<Category[]>(['categories'], updatedCategories);

                if (import.meta.env.DEV) {
                    console.log('✅ Updated cache with deactivated category:', {
                        beforeUpdate: existingCategory,
                        afterUpdate: categoryWithCorrectStatus,
                        allStatuses: updatedCategories.map(c => ({ id: c.id, name: c.name, status: c.status })),
                    });
                }

                // Double-check the cache was updated correctly
                const verifyCategories = queryClient.getQueryData<Category[]>(['categories']);
                const verifyCategory = verifyCategories?.find(c => c.id === id);
                if (import.meta.env.DEV) {
                    console.log('🔍 Cache verification after deactivate:', {
                        foundCategory: verifyCategory,
                        status: verifyCategory?.status,
                        isInactive: verifyCategory?.status === CategoryStatus.INACTIVE,
                    });
                }

                // If cache doesn't have correct status, force it again
                if (verifyCategory && verifyCategory.status !== CategoryStatus.INACTIVE) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ Cache status incorrect after update, forcing INACTIVE again');
                    }
                    const correctedCategories = (verifyCategories || []).map((category) =>
                        category.id === id ? { ...category, status: CategoryStatus.INACTIVE } : category
                    );
                    queryClient.setQueryData<Category[]>(['categories'], correctedCategories);
                }
            }

            // Success notification removed - will be handled by SuccessModal in component

            // DO NOT refetch automatically - the optimistic update + API response is sufficient
            // Refetching can cause the status to revert if backend hasn't fully updated yet
            // User can manually refresh if needed
        },
        onError: (error: any, _id, context) => {
            // Only rollback if there was a real error
            // Don't rollback if the error is just a wrong status in response
            if (context?.previousCategories) {
                // Check if the error is a status mismatch vs a real API error
                const isStatusError = error?.message?.includes('status') || 
                                     error?.response?.status === 422 ||
                                     error?.response?.status === 400;
                
                if (!isStatusError) {
                    // Only rollback on real API errors (network, 500, etc.)
                    queryClient.setQueryData<Category[]>(['categories'], context.previousCategories);
                } else {
                    // For status errors, keep the optimistic update (INACTIVE)
                    // The backend might have updated but returned wrong status
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ Status error but keeping INACTIVE status:', error);
                    }
                }
            }

            const errorMessage =
                error?.response?.data?.message ||
                error?.message ||
                'Failed to deactivate category. Please try again.';
            showError(errorMessage);
        },
    });

    /**
     * Delete category mutation
     */
    const deleteMutation = useMutation({
        mutationFn: (id: string) => categoryService.delete(id),
        onSuccess: async () => {
            // Success notification removed - will be handled by SuccessModal in component
            await queryClient.invalidateQueries({ queryKey: ['categories'] });
            await queryClient.refetchQueries({ queryKey: ['categories'] });
        },
        onError: (error: any) => {
            const errorMessage =
                error?.response?.data?.message ||
                error?.message ||
                'Failed to delete category. Please try again.';
            showError(errorMessage);
        },
    });

    /**
     * Validate category name
     */
    const validateName = useCallback(
        async (name: string, excludeId?: string): Promise<string | null> => {
            if (!name || name.trim() === '') {
                return 'Category name is required';
            }

            const existingCategories = queryClient.getQueryData<Category[]>(['categories']) || [];
            const duplicate = existingCategories.find(
                (category) => category.name.toLowerCase() === name.toLowerCase().trim() && category.id !== excludeId
            );

            if (duplicate) {
                return 'Category name already exists. Please choose a different name.';
            }

            return null;
        },
        [queryClient]
    );

    /**
     * Handle category creation
     */
    const handleCreate = useCallback(
        async (data: CategoryFormData) => {
            const validationError = await validateName(data.name);
            if (validationError) {
                showError(validationError);
                throw new Error(validationError);
            }

            try {
                await createMutation.mutateAsync({
                    name: data.name.trim(),
                });
            } catch (error) {
                throw error;
            }
        },
        [validateName, createMutation, showError]
    );

    /**
     * Handle category update
     */
    const handleUpdate = useCallback(
        async (id: string, data: CategoryFormData) => {
            const validationError = await validateName(data.name, id);
            if (validationError) {
                showError(validationError);
                throw new Error(validationError);
            }

            try {
                await updateMutation.mutateAsync({
                    id,
                    data: {
                        name: data.name.trim(),
                    },
                });
            } catch (error) {
                throw error;
            }
        },
        [updateMutation, validateName, showError]
    );

    /**
     * Handle category activation
     */
    const handleActivate = useCallback(
        async (id: string) => {
            await activateMutation.mutateAsync(id);
        },
        [activateMutation]
    );

    /**
     * Handle category deactivation
     */
    const handleDeactivate = useCallback(
        async (id: string) => {
            await deactivateMutation.mutateAsync(id);
        },
        [deactivateMutation]
    );

    /**
     * Handle category deletion
     */
    const handleDelete = useCallback(
        async (id: string) => {
            await deleteMutation.mutateAsync(id);
        },
        [deleteMutation]
    );

    /**
     * Filtered categories based on search term
     */
    const filteredCategories = useMemo(() => {
        if (!searchTerm.trim()) {
            return categories;
        }

        const term = searchTerm.toLowerCase().trim();
        return categories.filter((category) => category.name.toLowerCase().includes(term));
    }, [categories, searchTerm]);

    const isMutating =
        createMutation.isPending ||
        updateMutation.isPending ||
        activateMutation.isPending ||
        deactivateMutation.isPending ||
        deleteMutation.isPending;

    return {
        categories,
        isLoading,
        isMutating,
        filteredCategories,
        searchTerm,
        handleCreate,
        handleUpdate,
        handleActivate,
        handleDeactivate,
        handleDelete,
        setSearchTerm,
        validateName,
    };
};

