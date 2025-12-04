/**
 * Custom hook for Tag Management
 * Encapsulates all business logic for managing tags
 */
import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tagService } from '../services/tag.service';
import { Tag, TagFormData, CreateTagRequest, UpdateTagRequest, TagStatus } from '../types/tag.types';
import { useNotification } from '@hooks/useNotification';

/**
 * Return type for useTagManagement hook
 */
export interface UseTagManagementReturn {
    tags: Tag[];
    isLoading: boolean;
    isMutating: boolean;
    handleCreate: (data: TagFormData) => Promise<void>;
    handleUpdate: (id: string, data: TagFormData) => Promise<void>;
    handleActivate: (id: string) => Promise<void>;
    handleDeactivate: (id: string) => Promise<void>;
    handleDelete: (id: string) => Promise<void>;
    validateName: (name: string, excludeId?: string) => Promise<string | null>;
}

/**
 * Custom hook for Tag Management
 */
export const useTagManagement = (): UseTagManagementReturn => {
    const queryClient = useQueryClient();
    const { showSuccess, showError } = useNotification();

    const { data: tags = [], isLoading } = useQuery({
        queryKey: ['tags'],
        queryFn: () => tagService.getAll({ page_size: 100 }), // Fetch up to 100 tags (API max)
        staleTime: 0, // Always consider data stale to ensure fresh data after mutations
        refetchOnWindowFocus: false, // Disable auto-refetch on focus to prevent overwriting optimistic updates
    });

    const createMutation = useMutation({
        mutationFn: (data: CreateTagRequest) => tagService.create(data),
        onSuccess: async () => {
            // Success notification removed - will be handled by SuccessModal in component
            await queryClient.invalidateQueries({ queryKey: ['tags'] });
            await queryClient.refetchQueries({ queryKey: ['tags'] });
        },
        onError: (error: any) => {
            const status = error?.response?.status || error?.status;
            const errorDetail = error?.response?.data?.detail || error?.response?.data?.message || error?.message || '';
            const errorDetailLower = errorDetail.toLowerCase();
            
            // Check if it's a duplicate name error (400 status)
            const isDuplicateError = 
                status === 400 &&
                (errorDetailLower.includes('already exists') || 
                 errorDetailLower.includes('duplicate') ||
                 errorDetailLower.includes('tag with name'));
            
            // Check if it's a validation error (422 status) for minimum length
            const isValidationError = 
                status === 422 &&
                (errorDetailLower.includes('min') || 
                 errorDetailLower.includes('minimum') ||
                 errorDetailLower.includes('at least') ||
                 errorDetailLower.includes('3 character'));
            
            // Don't show toast for validation errors - handled inline in form
            if (isValidationError) {
                return; // Exit early, error will be handled inline in TagForm
            }
            
            // Show custom message for duplicate errors
            if (isDuplicateError) {
                showError('Tag name already exists. Please choose a different name.');
            } else {
                // Show toast for other errors
                showError(error?.response?.data?.message || error?.response?.data?.detail || error?.message || 'Failed to create tag. Please try again.');
            }
        },
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, data }: { id: string; data: UpdateTagRequest }) => tagService.update(id, data),
        onSuccess: async () => {
            // Success notification removed - will be handled by SuccessModal in component
            await queryClient.invalidateQueries({ queryKey: ['tags'] });
            await queryClient.refetchQueries({ queryKey: ['tags'] });
        },
        onError: (error: any) => {
            showError(error?.response?.data?.message || error?.message || 'Failed to update tag. Please try again.');
        },
    });

    const activateMutation = useMutation({
        mutationFn: (id: string) => tagService.activate(id),
        onMutate: async (id) => {
            // Cancel any outgoing refetches to avoid overwriting optimistic update
            await queryClient.cancelQueries({ queryKey: ['tags'] });

            // Snapshot the previous value
            const previousTags = queryClient.getQueryData<Tag[]>(['tags']);

            // Optimistically update the tag status
            if (previousTags) {
                const updatedTags = previousTags.map((tag) =>
                    tag.id === id ? { ...tag, status: TagStatus.ACTIVE } : tag
                );
                queryClient.setQueryData<Tag[]>(['tags'], updatedTags);
                
                if (import.meta.env.DEV) {
                    console.log('🔄 Optimistic update - set to ACTIVE:', {
                        id,
                        updatedTag: updatedTags.find(t => t.id === id),
                    });
                }
            }

            return { previousTags };
        },
        onSuccess: async (updatedTag, id) => {
            if (import.meta.env.DEV) {
                console.log('✅ Tag activated successfully:', {
                    updatedTag,
                    id,
                    tagStatus: updatedTag?.status,
                });
            }
            
            // Ensure the tag has the correct status
            const tagWithCorrectStatus: Tag = {
                ...updatedTag,
                status: TagStatus.ACTIVE, // Force ACTIVE status
            };
            
            // Update the cache with the returned tag data immediately
            const currentTags = queryClient.getQueryData<Tag[]>(['tags']);
            if (currentTags) {
                const updatedTags = currentTags.map((tag) =>
                    tag.id === id ? tagWithCorrectStatus : tag
                );
                queryClient.setQueryData<Tag[]>(['tags'], updatedTags);
                
                if (import.meta.env.DEV) {
                    console.log('✅ Updated cache with activated tag:', {
                        beforeUpdate: currentTags.find(t => t.id === id),
                        afterUpdate: tagWithCorrectStatus,
                    });
                }
            }

            // Success notification removed - will be handled by SuccessModal in component

            // Verify the cache was updated correctly
            const verifyTags = queryClient.getQueryData<Tag[]>(['tags']);
            const verifiedTag = verifyTags?.find(t => t.id === id);
            if (import.meta.env.DEV) {
                console.log('🔍 Cache verification after activate:', {
                    foundTag: verifiedTag,
                    status: verifiedTag?.status,
                    isActive: verifiedTag?.status === TagStatus.ACTIVE,
                });
            }
            
            // IMPORTANT: Check if backend actually updated the status
            // The service layer adds a _backendStatusCorrect flag to indicate if backend returned correct status
            const backendStatusCorrect = (updatedTag as any)?._backendStatusCorrect !== false;
            
            if (!backendStatusCorrect && import.meta.env.DEV) {
                console.warn('⚠️ Backend returned incorrect status (still inactive). Preserving cache update and skipping refetch.');
                console.warn('⚠️ This suggests the backend may not have processed the status update correctly.');
                console.warn('⚠️ Backend status correct flag:', (updatedTag as any)?._backendStatusCorrect);
                // Don't refetch if backend didn't update - preserve our cache update
                // The user will see the correct status, and if backend eventually updates, next manual refresh will sync
                return;
            }
            
            // Backend status matches, so we can safely refetch after a short delay
            if (import.meta.env.DEV) {
                console.log('✅ Backend status is correct, will refetch after delay');
            }
            setTimeout(async () => {
                // Double-check cache one more time before refetching
                const preRefetchCheck = queryClient.getQueryData<Tag[]>(['tags']);
                const preRefetchTag = preRefetchCheck?.find(t => t.id === id);
                if (preRefetchTag?.status === TagStatus.ACTIVE) {
                    await queryClient.invalidateQueries({ queryKey: ['tags'] });
                    await queryClient.refetchQueries({ 
                        queryKey: ['tags'],
                        type: 'active' 
                    });
                } else {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ Cache changed before refetch, skipping to preserve ACTIVE status');
                    }
                }
            }, 1000);
        },
        onError: (error: any, _id, context) => {
            // Rollback to previous value on error
            if (context?.previousTags) {
                queryClient.setQueryData<Tag[]>(['tags'], context.previousTags);
            }

            showError(error?.response?.data?.message || error?.message || 'Failed to activate tag. Please try again.');
        },
    });

    const deactivateMutation = useMutation({
        mutationFn: (id: string) => tagService.deactivate(id),
        onMutate: async (id) => {
            // Cancel any outgoing refetches to avoid overwriting optimistic update
            await queryClient.cancelQueries({ queryKey: ['tags'] });

            // Snapshot the previous value
            const previousTags = queryClient.getQueryData<Tag[]>(['tags']);

            // Optimistically update the tag status
            if (previousTags) {
                const updatedTags = previousTags.map((tag) =>
                    tag.id === id ? { ...tag, status: TagStatus.INACTIVE } : tag
                );
                queryClient.setQueryData<Tag[]>(['tags'], updatedTags);
                
                if (import.meta.env.DEV) {
                    console.log('🔄 Optimistic update - set to INACTIVE:', {
                        id,
                        updatedTag: updatedTags.find(t => t.id === id),
                    });
                }
            }

            return { previousTags };
        },
        onSuccess: async (updatedTag, id) => {
            if (import.meta.env.DEV) {
                console.log('✅ Tag deactivated successfully:', {
                    updatedTag,
                    id,
                    tagStatus: updatedTag?.status,
                });
            }   
            
            // Ensure the tag has the correct status
            const tagWithCorrectStatus: Tag = {
                ...updatedTag,
                status: TagStatus.INACTIVE, // Force INACTIVE status
            };
            
            // Update the cache with the returned tag data immediately
            const currentTags = queryClient.getQueryData<Tag[]>(['tags']);
            if (currentTags) {
                const updatedTags = currentTags.map((tag) =>
                    tag.id === id ? tagWithCorrectStatus : tag
                );
                queryClient.setQueryData<Tag[]>(['tags'], updatedTags);
                
                if (import.meta.env.DEV) {
                    console.log('✅ Updated cache with deactivated tag:', {
                        beforeUpdate: currentTags.find(t => t.id === id),
                        afterUpdate: tagWithCorrectStatus,
                    });
                }
            }

            // Success notification removed - will be handled by SuccessModal in component

            // Verify the cache was updated correctly
            const verifyTags = queryClient.getQueryData<Tag[]>(['tags']);
            const verifiedTag = verifyTags?.find(t => t.id === id);
            if (import.meta.env.DEV) {
                console.log('🔍 Cache verification after deactivate:', {
                    foundTag: verifiedTag,
                    status: verifiedTag?.status,
                    isInactive: verifiedTag?.status === TagStatus.INACTIVE,
                });
            }
            
            // IMPORTANT: Check if backend actually updated the status
            // The service layer adds a _backendStatusCorrect flag to indicate if backend returned correct status
            const backendStatusCorrect = (updatedTag as any)?._backendStatusCorrect !== false;
            
            if (!backendStatusCorrect && import.meta.env.DEV) {
                console.warn('⚠️ Backend returned incorrect status (still active). Preserving cache update and skipping refetch.');
                console.warn('⚠️ This suggests the backend may not have processed the status update correctly.');
                console.warn('⚠️ Backend status correct flag:', (updatedTag as any)?._backendStatusCorrect);
                // Don't refetch if backend didn't update - preserve our cache update
                // The user will see the correct status, and if backend eventually updates, next manual refresh will sync
                return;
            }
            
            // Verify cache one more time before refetching
            const finalCheck = queryClient.getQueryData<Tag[]>(['tags']);
            const finalTag = finalCheck?.find(t => t.id === id);
            if (import.meta.env.DEV) {
                console.log('🔍 Final cache check before refetch:', {
                    foundTag: finalTag,
                    status: finalTag?.status,
                    isInactive: finalTag?.status === TagStatus.INACTIVE,
                });
            }
            
            // Only refetch if cache is still correct AND backend returned correct status
            if (finalTag?.status === TagStatus.INACTIVE && backendStatusCorrect) {
                // Backend status matches, so we can safely refetch after a short delay
                if (import.meta.env.DEV) {
                    console.log('✅ Backend status is correct, will refetch after delay');
                }
                setTimeout(async () => {
                    // Double-check cache one more time before refetching
                    const preRefetchCheck = queryClient.getQueryData<Tag[]>(['tags']);
                    const preRefetchTag = preRefetchCheck?.find(t => t.id === id);
                    if (preRefetchTag?.status === TagStatus.INACTIVE) {
                        await queryClient.invalidateQueries({ queryKey: ['tags'] });
                        await queryClient.refetchQueries({ 
                            queryKey: ['tags'],
                            type: 'active' 
                        });
                    } else {
                        if (import.meta.env.DEV) {
                            console.warn('⚠️ Cache changed before refetch, skipping to preserve INACTIVE status');
                        }
                    }
                }, 1000);
            } else {
                if (import.meta.env.DEV) {
                    console.warn('⚠️ Skipping refetch - cache incorrect or backend status wrong');
                    console.warn('⚠️ Cache status:', finalTag?.status);
                    console.warn('⚠️ Backend status correct:', backendStatusCorrect);
                }
            }
        },
        onError: (error: any, _id, context) => {
            // Rollback to previous value on error
            if (context?.previousTags) {
                queryClient.setQueryData<Tag[]>(['tags'], context.previousTags);
            }

            showError(error?.response?.data?.message || error?.message || 'Failed to deactivate tag. Please try again.');
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => tagService.delete(id),
        onSuccess: async () => {
            // Success notification removed - will be handled by SuccessModal in component
            await queryClient.invalidateQueries({ queryKey: ['tags'] });
            await queryClient.refetchQueries({ queryKey: ['tags'] });
        },
        onError: (error: any) => {
            showError(error?.response?.data?.message || error?.message || 'Failed to delete tag. Please try again.');
        },
    });

    const validateName = useCallback(
        async (name: string, excludeId?: string): Promise<string | null> => {
            if (!name || name.trim() === '') {
                return 'Tag name is required';
            }

            const existingTags = queryClient.getQueryData<Tag[]>(['tags']) || [];
            const duplicate = existingTags.find(
                (tag) => tag.name.toLowerCase() === name.toLowerCase().trim() && tag.id !== excludeId
            );

            if (duplicate) {
                return 'Tag name already exists. Please choose a different name.';
            }

            return null;
        },
        [queryClient]
    );

    const handleCreate = useCallback(
        async (data: TagFormData) => {
            // Skip client-side validation for duplicate check - let backend handle it
            // This allows us to catch the error properly and show inline validation
            try {
                await createMutation.mutateAsync({ name: data.name.trim() });
            } catch (error: any) {
                // Re-throw the error so it can be caught by TagForm for inline validation
                throw error;
            }
        },
        [createMutation]
    );

    const handleUpdate = useCallback(
        async (id: string, data: TagFormData) => {
            const validationError = await validateName(data.name, id);
            if (validationError) {
                showError(validationError);
                return;
            }
            await updateMutation.mutateAsync({ id, data: { name: data.name.trim() } });
        },
        [validateName, updateMutation, showError]
    );

    const handleActivate = useCallback(async (id: string) => {
        await activateMutation.mutateAsync(id);
    }, [activateMutation]);

    const handleDeactivate = useCallback(async (id: string) => {
        await deactivateMutation.mutateAsync(id);
    }, [deactivateMutation]);

    const handleDelete = useCallback(async (id: string) => {
        await deleteMutation.mutateAsync(id);
    }, [deleteMutation]);

    const isMutating =
        createMutation.isPending ||
        updateMutation.isPending ||
        activateMutation.isPending ||
        deactivateMutation.isPending ||
        deleteMutation.isPending;

    return {
        tags,
        isLoading,
        isMutating,
        handleCreate,
        handleUpdate,
        handleActivate,
        handleDeactivate,
        handleDelete,
        validateName,
    };
};

