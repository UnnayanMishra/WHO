/**
 * Custom hook for Evaluation Criteria Management
 * Encapsulates all business logic for managing evaluation criteria
 */
import { useState, useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { evaluationCriteriaService } from '../services/evaluation-criteria.service';
import {
    EvaluationCriterion,
    EvaluationCriteriaFormData,
    CreateEvaluationCriteriaRequest,
    UpdateEvaluationCriteriaRequest,
    EvaluationCriteriaStatus,
} from '../types/evaluation-criteria.types';
import { useNotification } from '@hooks/useNotification';

/**
 * Return type for useEvaluationCriteriaManagement hook
 */
export interface UseEvaluationCriteriaManagementReturn {
    /**
     * List of evaluation criteria
     */
    criteria: EvaluationCriterion[];
    /**
     * Whether criteria are loading
     */
    isLoading: boolean;
    /**
     * Whether a mutation is in progress
     */
    isMutating: boolean;
    /**
     * Filtered criteria based on search
     */
    filteredCriteria: EvaluationCriterion[];
    /**
     * Search term
     */
    searchTerm: string;
    /**
     * Handle criteria creation
     */
    handleCreate: (data: EvaluationCriteriaFormData) => Promise<void>;
    /**
     * Handle criteria update
     */
    handleUpdate: (id: string, data: EvaluationCriteriaFormData) => Promise<void>;
    /**
     * Handle criteria activation
     */
    handleActivate: (id: string) => Promise<void>;
    /**
     * Handle criteria deactivation
     */
    handleDeactivate: (id: string) => Promise<void>;
    /**
     * Handle criteria deletion
     */
    handleDelete: (id: string) => Promise<void>;
    /**
     * Set search term
     */
    setSearchTerm: (term: string) => void;
    /**
     * Validate criteria name
     */
    validateName: (name: string, excludeId?: string) => Promise<string | null>;
}

/**
 * Custom hook for Evaluation Criteria Management
 * @returns Hook return object with criteria, handlers, and state
 */
export const useEvaluationCriteriaManagement = (): UseEvaluationCriteriaManagementReturn => {
    const queryClient = useQueryClient();
    const { showSuccess, showError } = useNotification();
    const [searchTerm, setSearchTerm] = useState('');

    /**
     * Fetch all evaluation criteria
     */
    const { data: criteria = [], isLoading } = useQuery({
        queryKey: ['evaluation-criteria'],
        queryFn: () => evaluationCriteriaService.getAll(),
        staleTime: 5 * 60 * 1000, // 5 minutes - don't refetch too often
        refetchOnWindowFocus: false, // Disable to prevent overwriting status changes
        refetchOnMount: false, // Don't refetch on mount if we have data
        refetchOnReconnect: false, // Don't refetch on reconnect
        retry: 1,
    });

    /**
     * Create criteria mutation
     */
    const createMutation = useMutation({
        mutationFn: (data: CreateEvaluationCriteriaRequest) => evaluationCriteriaService.create(data),
        onMutate: async (newCriterion) => {
            // Cancel any outgoing refetches to avoid overwriting optimistic update
            await queryClient.cancelQueries({ queryKey: ['evaluation-criteria'] });

            // Snapshot the previous value
            const previousCriteria = queryClient.getQueryData<EvaluationCriterion[]>(['evaluation-criteria']);

            // Optimistically update with a temporary criterion
            if (previousCriteria) {
                const optimisticCriterion: EvaluationCriterion = {
                    id: `temp-${Date.now()}`,
                    name: newCriterion.name,
                    systemPrompt: newCriterion.systemPrompt,
                    status: EvaluationCriteriaStatus.ACTIVE,
                };
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], [
                    optimisticCriterion,
                    ...previousCriteria,
                ]);
            }

            return { previousCriteria };
        },
        onSuccess: async (newCriterion) => {
            if (import.meta.env.DEV) {
                console.log('✅ Evaluation criterion created successfully:', newCriterion);
            }
            
            // Update cache with the real criterion from API
            const currentCriteria = queryClient.getQueryData<EvaluationCriterion[]>(['evaluation-criteria']);
            if (currentCriteria) {
                // Remove temporary criterion and add the real one
                const updatedCriteria = currentCriteria.filter(c => !c.id.startsWith('temp-'));
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], [
                    newCriterion,
                    ...updatedCriteria,
                ]);
            }

            // Success notification removed - will be handled by SuccessModal in component

            // Invalidate and refetch to ensure we have the latest data
            await queryClient.invalidateQueries({ queryKey: ['evaluation-criteria'] });
            await queryClient.refetchQueries({ queryKey: ['evaluation-criteria'] });
        },
        onError: (error: any, variables, context) => {
            // Rollback to previous value on error
            if (context?.previousCriteria) {
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], context.previousCriteria);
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
                 errorDetailLower.includes('3 character') ||
                 errorDetailLower.includes('10 character'));
            
            // Don't show toast for validation errors - handled inline in form
            if (isValidationError) {
                return; // Exit early, error will be handled inline in EvaluationCriteriaForm
            }

            // Extract detailed error message
            let errorMessage = 'Failed to create evaluation criterion. Please try again.';
            
            if (error?.response?.data) {
                const responseData = error?.response?.data;
                
                // Try to get validation errors first - check multiple formats
                // Format 1: { errors: { field: ["message"] } }
                const errors = responseData?.errors;
                if (errors && typeof errors === 'object') {
                    const errorMessages = Object.entries(errors)
                        .flatMap(([field, messages]: [string, any]) => 
                            Array.isArray(messages) 
                                ? messages.map((msg: string) => `${field}: ${msg}`)
                                : [`${field}: ${messages}`]
                        );
                    if (errorMessages.length > 0) {
                        errorMessage = errorMessages.join(', ');
                    }
                }
                // Format 2: FastAPI { detail: [...] } or { detail: string }
                else if (responseData?.detail) {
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
                }
                // Format 3: { message: string }
                else if (responseData?.message) {
                    errorMessage = responseData.message;
                }
                // Format 4: If we can't parse, show the full response in dev mode
                else if (import.meta.env.DEV && Object.keys(responseData).length > 0) {
                    errorMessage = `Validation failed. Response: ${JSON.stringify(responseData, null, 2)}`;
                }
            } else if (error?.message) {
                errorMessage = error.message;
            }
            
            if (import.meta.env.DEV) {
                console.error('❌ Evaluation criterion creation error:', {
                    error,
                    variables,
                    responseData: error?.response?.data,
                    responseErrors: error?.response?.data?.errors,
                    status: error?.response?.status,
                    errorMessage,
                });
            }
            showError(errorMessage);
        },
    });

    /**
     * Update criteria mutation
     */
    const updateMutation = useMutation({
        mutationFn: ({ id, data }: { id: string; data: UpdateEvaluationCriteriaRequest }) =>
            evaluationCriteriaService.update(id, data),
        onMutate: async ({ id, data }) => {
            // Cancel any outgoing refetches to avoid overwriting optimistic update
            await queryClient.cancelQueries({ queryKey: ['evaluation-criteria'] });

            // Snapshot the previous value
            const previousCriteria = queryClient.getQueryData<EvaluationCriterion[]>(['evaluation-criteria']);

            // Optimistically update the criterion
            if (previousCriteria) {
                const updatedCriteria = previousCriteria.map((criterion) =>
                    criterion.id === id
                        ? {
                              ...criterion,
                              name: data.name || criterion.name,
                              systemPrompt: data.systemPrompt,
                          }
                        : criterion
                );
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], updatedCriteria);
            }

            return { previousCriteria };
        },
        onSuccess: async (updatedCriterion, variables) => {
            if (import.meta.env.DEV) {
                console.log('✅ Evaluation criterion updated successfully:', {
                    updatedCriterion,
                    variables,
                });
            }
            
            // Update cache with the returned criterion data immediately
            const currentCriteria = queryClient.getQueryData<EvaluationCriterion[]>(['evaluation-criteria']);
            if (currentCriteria && updatedCriterion) {
                const updatedCriteria = currentCriteria.map((criterion) =>
                    criterion.id === variables.id ? updatedCriterion : criterion
                );
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], updatedCriteria);
            }

            // Success notification removed - will be handled by SuccessModal in component

            // Invalidate and refetch to ensure we have the latest data
            await queryClient.invalidateQueries({ queryKey: ['evaluation-criteria'] });
            await queryClient.refetchQueries({ queryKey: ['evaluation-criteria'] });
        },
        onError: (error: any, variables, context) => {
            // Rollback to previous value on error
            if (context?.previousCriteria) {
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], context.previousCriteria);
            }

            const errorMessage =
                error?.response?.data?.message ||
                error?.message ||
                'Failed to update evaluation criterion. Please try again.';
            if (import.meta.env.DEV) {
                console.error('❌ Evaluation criterion update error:', {
                    error,
                    variables,
                    responseData: error?.response?.data,
                });
            }
            showError(errorMessage);
        },
    });

    /**
     * Activate criteria mutation
     */
    const activateMutation = useMutation({
        mutationFn: (id: string) => evaluationCriteriaService.activate(id),
        onMutate: async (id) => {
            // Cancel any outgoing refetches to avoid overwriting optimistic update
            await queryClient.cancelQueries({ queryKey: ['evaluation-criteria'] });

            // Snapshot the previous value
            const previousCriteria = queryClient.getQueryData<EvaluationCriterion[]>(['evaluation-criteria']);

            // Optimistically update the criterion status
            if (previousCriteria) {
                const updatedCriteria = previousCriteria.map((criterion) =>
                    criterion.id === id ? { ...criterion, status: EvaluationCriteriaStatus.ACTIVE } : criterion
                );
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], updatedCriteria);
            }

            return { previousCriteria };
        },
        onSuccess: async (updatedCriterion, id) => {
            if (import.meta.env.DEV) {
                console.log('✅ Evaluation criterion activated successfully:', {
                    updatedCriterion,
                    id,
                    criterionStatus: updatedCriterion?.status,
                    statusType: typeof updatedCriterion?.status,
                    isActive: updatedCriterion?.status === EvaluationCriteriaStatus.ACTIVE,
                    isInactive: updatedCriterion?.status === EvaluationCriteriaStatus.INACTIVE,
                });
            }
            
            // Ensure the criterion has the correct status
            const criterionWithCorrectStatus: EvaluationCriterion = {
                ...updatedCriterion,
                status: EvaluationCriteriaStatus.ACTIVE, // Force ACTIVE status
            };
            
            // Update the cache with the returned criterion data immediately
            const currentCriteria = queryClient.getQueryData<EvaluationCriterion[]>(['evaluation-criteria']);
            if (currentCriteria) {
                const updatedCriteria = currentCriteria.map((criterion) =>
                    criterion.id === id ? criterionWithCorrectStatus : criterion
                );
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], updatedCriteria);
                if (import.meta.env.DEV) {
                    console.log('✅ Updated cache with activated criterion:', {
                        beforeUpdate: currentCriteria.find(c => c.id === id),
                        afterUpdate: criterionWithCorrectStatus,
                        allCriteria: updatedCriteria.map(c => ({ id: c.id, name: c.name, status: c.status })),
                    });
                }
            }
            
            // Success notification removed - will be handled by SuccessModal in component
            
            // DO NOT refetch automatically - the optimistic update + API response is sufficient
            // Refetching can cause the status to revert if backend hasn't fully updated yet
            // User can manually refresh if needed
        },
        onError: (error: any, id, context) => {
            // Rollback to previous value on error
            if (context?.previousCriteria) {
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], context.previousCriteria);
            }

            const errorMessage =
                error?.response?.data?.message ||
                error?.message ||
                'Failed to activate evaluation criterion. Please try again.';
            if (import.meta.env.DEV) {
                console.error('❌ Evaluation criterion activation error:', {
                    error,
                    id,
                    responseData: error?.response?.data,
                });
            }
            showError(errorMessage);
        },
    });

    /**
     * Deactivate criteria mutation
     */
    const deactivateMutation = useMutation({
        mutationFn: (id: string) => evaluationCriteriaService.deactivate(id),
        onMutate: async (id) => {
            // Cancel any outgoing refetches to avoid overwriting optimistic update
            await queryClient.cancelQueries({ queryKey: ['evaluation-criteria'] });

            // Snapshot the previous value
            const previousCriteria = queryClient.getQueryData<EvaluationCriterion[]>(['evaluation-criteria']);

            // Optimistically update the criterion status
            if (previousCriteria) {
                const updatedCriteria = previousCriteria.map((criterion) =>
                    criterion.id === id ? { ...criterion, status: EvaluationCriteriaStatus.INACTIVE } : criterion
                );
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], updatedCriteria);
                
                if (import.meta.env.DEV) {
                    console.log('🔄 Optimistic update - set to INACTIVE:', {
                        id,
                        updatedCriterion: updatedCriteria.find(c => c.id === id),
                        allCriteria: updatedCriteria.map(c => ({ id: c.id, name: c.name, status: c.status })),
                    });
                }
            }

            return { previousCriteria };
        },
        onSuccess: async (updatedCriterion, id) => {
            if (import.meta.env.DEV) {
                console.log('✅ Evaluation criterion deactivated successfully:', {
                    updatedCriterion,
                    id,
                    criterionStatus: updatedCriterion?.status,
                    statusType: typeof updatedCriterion?.status,
                    isActive: updatedCriterion?.status === EvaluationCriteriaStatus.ACTIVE,
                    isInactive: updatedCriterion?.status === EvaluationCriteriaStatus.INACTIVE,
                });
            }
            
            // Ensure the criterion has the correct status
            const criterionWithCorrectStatus: EvaluationCriterion = {
                ...updatedCriterion,
                status: EvaluationCriteriaStatus.INACTIVE, // Force INACTIVE status
            };
            
            // Update the cache with the returned criterion data immediately
            const currentCriteria = queryClient.getQueryData<EvaluationCriterion[]>(['evaluation-criteria']);
            if (currentCriteria) {
                const updatedCriteria = currentCriteria.map((criterion) =>
                    criterion.id === id ? criterionWithCorrectStatus : criterion
                );
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], updatedCriteria);
                if (import.meta.env.DEV) {
                    console.log('✅ Updated cache with deactivated criterion:', {
                        beforeUpdate: currentCriteria.find(c => c.id === id),
                        afterUpdate: criterionWithCorrectStatus,
                        allCriteria: updatedCriteria.map(c => ({ id: c.id, name: c.name, status: c.status })),
                    });
                }
            }
            
            // Success notification removed - will be handled by SuccessModal in component
            
            // DO NOT refetch automatically - the optimistic update + API response is sufficient
            // Refetching can cause the status to revert if backend hasn't fully updated yet
            // User can manually refresh if needed
        },
        onError: (error: any, id, context) => {
            // Rollback to previous value on error
            if (context?.previousCriteria) {
                queryClient.setQueryData<EvaluationCriterion[]>(['evaluation-criteria'], context.previousCriteria);
            }

            const errorMessage =
                error?.response?.data?.message ||
                error?.message ||
                'Failed to deactivate evaluation criterion. Please try again.';
            if (import.meta.env.DEV) {
                console.error('❌ Evaluation criterion deactivation error:', {
                    error,
                    id,
                    responseData: error?.response?.data,
                });
            }
            showError(errorMessage);
        },
    });

    /**
     * Delete criteria mutation
     */
    const deleteMutation = useMutation({
        mutationFn: (id: string) => evaluationCriteriaService.delete(id),
        onSuccess: async () => {
            // Success notification removed - will be handled by SuccessModal in component
            await queryClient.invalidateQueries({ queryKey: ['evaluation-criteria'] });
            await queryClient.refetchQueries({ queryKey: ['evaluation-criteria'] });
        },
        onError: (error: any) => {
            const errorMessage =
                error?.response?.data?.message ||
                error?.message ||
                'Failed to delete evaluation criterion. Please try again.';
            showError(errorMessage);
        },
    });

    /**
     * Validate criteria name
     */
    const validateName = useCallback(
        async (name: string, excludeId?: string): Promise<string | null> => {
            if (!name || name.trim() === '') {
                return 'Criteria name is required';
            }

            const existingCriteria = queryClient.getQueryData<EvaluationCriterion[]>(['evaluation-criteria']) || [];
            const duplicate = existingCriteria.find(
                (criterion) => criterion.name.toLowerCase() === name.toLowerCase().trim() && criterion.id !== excludeId
            );

            if (duplicate) {
                return 'Criteria name already exists. Please choose a different name.';
            }

            return null;
        },
        [queryClient]
    );

    /**
     * Handle criteria creation
     */
    const handleCreate = useCallback(
        async (data: EvaluationCriteriaFormData) => {
            const validationError = await validateName(data.name);
            if (validationError) {
                showError(validationError);
                throw new Error(validationError); // Throw so form can catch and stay open
            }

            if (!data.systemPrompt || data.systemPrompt.trim() === '') {
                const errorMsg = 'System prompt is required';
                showError(errorMsg);
                throw new Error(errorMsg); // Throw so form can catch and stay open
            }

            // Validate minimum length for prompt (backend requirement: at least 10 characters)
            const trimmedPrompt = data.systemPrompt.trim();
            if (trimmedPrompt.length < 10) {
                const errorMsg = 'System prompt must be at least 10 characters';
                showError(errorMsg);
                throw new Error(errorMsg); // Throw so form can catch and stay open
            }

            try {
                await createMutation.mutateAsync({
                    name: data.name.trim(),
                    systemPrompt: trimmedPrompt,
                });
            } catch (error) {
                // Re-throw to let form handle it
                throw error;
            }
        },
        [validateName, createMutation, showError]
    );

    /**
     * Handle criteria update
     */
    const handleUpdate = useCallback(
        async (id: string, data: EvaluationCriteriaFormData) => {
            // Validate name
            const nameValidationError = await validateName(data.name, id);
            if (nameValidationError) {
                showError(nameValidationError);
                throw new Error(nameValidationError); // Throw so form can catch and stay open
            }

            if (!data.systemPrompt || data.systemPrompt.trim() === '') {
                showError('System prompt is required');
                throw new Error('System prompt is required'); // Throw so form can catch and stay open
            }

            // Validate minimum length for prompt
            const trimmedPrompt = data.systemPrompt.trim();
            if (trimmedPrompt.length < 10) {
                showError('System prompt must be at least 10 characters');
                throw new Error('System prompt must be at least 10 characters'); // Throw so form can catch and stay open
            }

            try {
                await updateMutation.mutateAsync({
                    id,
                    data: {
                        name: data.name.trim(),
                        systemPrompt: trimmedPrompt,
                    },
                });
            } catch (error) {
                // Re-throw to let form handle it
                throw error;
            }
        },
        [updateMutation, validateName, showError]
    );

    /**
     * Handle criteria activation
     */
    const handleActivate = useCallback(
        async (id: string) => {
            await activateMutation.mutateAsync(id);
        },
        [activateMutation]
    );

    /**
     * Handle criteria deactivation
     */
    const handleDeactivate = useCallback(
        async (id: string) => {
            await deactivateMutation.mutateAsync(id);
        },
        [deactivateMutation]
    );

    /**
     * Handle criteria deletion
     */
    const handleDelete = useCallback(
        async (id: string) => {
            await deleteMutation.mutateAsync(id);
        },
        [deleteMutation]
    );

    /**
     * Filtered criteria based on search term
     */
    const filteredCriteria = useMemo(() => {
        if (!searchTerm.trim()) {
            return criteria;
        }

        const term = searchTerm.toLowerCase().trim();
        return criteria.filter((criterion) => criterion.name.toLowerCase().includes(term));
    }, [criteria, searchTerm]);

    const isMutating =
        createMutation.isPending ||
        updateMutation.isPending ||
        activateMutation.isPending ||
        deactivateMutation.isPending ||
        deleteMutation.isPending;

    return {
        criteria,
        isLoading,
        isMutating,
        filteredCriteria,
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

