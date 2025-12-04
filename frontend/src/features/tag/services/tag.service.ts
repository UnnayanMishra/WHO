/**
 * Tag Service
 * Handles all API operations related to tags
 */
import { AxiosResponse } from 'axios';
import { axiosInstance } from '@core/config/axios.config';
import { ApiResponse, QueryParams } from '@core/types';
import { Tag, CreateTagRequest, UpdateTagRequest, TagStatus, TagCreatorType } from '../types/tag.types';

/**
 * Tag Service class
 * Handles all API operations for tags
 */
export class TagService {
    private endpoint = '/tags';

    /**
     * Normalizes status value from backend to frontend format
     * Backend may return "Active"/"Inactive", frontend expects "active"/"inactive"
     */
    private normalizeStatus(status: string): TagStatus {
        if (!status) return TagStatus.ACTIVE;
        const normalized = status.toLowerCase();
        return normalized === 'active' ? TagStatus.ACTIVE : TagStatus.INACTIVE;
    }

    /**
     * Normalizes a tag object to ensure status is in correct format
     * Maps snake_case backend fields to camelCase frontend fields
     */
    private normalizeTag(tag: any): Tag {
        // Map snake_case to camelCase and normalize status
        return {
            id: tag.id,
            name: tag.name,
            status: this.normalizeStatus(tag.status || 'active'),
            // Map created_by_user_id to createdBy (default to PROJECT_MANAGER if not available)
            // Note: Backend returns user_id, but frontend expects TagCreatorType enum
            // For now, we'll use a default or try to infer from the data
            createdBy: tag.createdBy || tag.created_by || TagCreatorType.PROJECT_MANAGER,
            // Map created_at to both dateCreated and createdAt
            dateCreated: tag.dateCreated || tag.created_at || tag.createdAt || new Date().toISOString(),
            createdAt: tag.createdAt || tag.created_at,
            updatedAt: tag.updatedAt || tag.updated_at,
            updated_at: tag.updated_at || tag.updatedAt,
            proposals_count: tag.proposals_count ?? 0,
        };
    }

    /**
     * Fetches all tags
     * @param params - Query parameters
     * @returns Promise with array of tags
     */
    async getAll(params?: QueryParams): Promise<Tag[]> {
        if (import.meta.env.DEV) {
            console.log('📤 Fetching tags:', {
                endpoint: this.endpoint,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}`,
                params,
            });
        }

        try {
            const response: AxiosResponse<any> =
                await axiosInstance.get(this.endpoint, { params });
            
            if (import.meta.env.DEV) {
                console.log('✅ Tags fetched successfully:', response.data);
            }

            let tags: Tag[] = [];

            // Handle paginated response structure: { tags: [], total: number, page: number, page_size: number }
            if (response.data?.tags && Array.isArray(response.data.tags)) {
                tags = response.data.tags;
            }
            // Handle standard ApiResponse structure: { data: [] }
            else if (response.data?.data && Array.isArray(response.data.data)) {
                tags = response.data.data;
            }
            // Handle direct array response
            else if (Array.isArray(response.data)) {
                tags = response.data;
            }

            // Normalize status for all tags
            return tags.map(tag => this.normalizeTag(tag));
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Fetch tags failed:', {
                    error,
                    endpoint: this.endpoint,
                    fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}`,
                    status: error?.response?.status,
                    responseData: error?.response?.data,
                });
            }
            // Return empty array on error to prevent UI breakage
            return [];
        }
    }

    /**
     * Fetches a single tag by ID
     * @param id - Tag ID
     * @returns Promise with tag
     */
    async getById(id: string): Promise<Tag> {
        const response: AxiosResponse<ApiResponse<Tag>> =
            await axiosInstance.get(`${this.endpoint}/${id}`);
        const tag = response.data?.data || response.data;
        return this.normalizeTag(tag);
    }

    /**
     * Creates a new tag
     * @param data - Tag data
     * @returns Promise with created tag
     */
    async create(data: CreateTagRequest): Promise<Tag> {
        const response: AxiosResponse<ApiResponse<Tag>> =
            await axiosInstance.post(this.endpoint, data);
        const tag = response.data?.data || response.data;
        return this.normalizeTag(tag);
    }

    /**
     * Updates an existing tag
     * @param id - Tag ID
     * @param data - Updated tag data
     * @returns Promise with updated tag
     */
    async update(id: string, data: Partial<Tag> | UpdateTagRequest): Promise<Tag> {
        if (import.meta.env.DEV) {
            console.log('📤 Updating tag:', {
                id,
                endpoint: `${this.endpoint}/${id}`,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}/${id}`,
                data,
            });
        }

        try {
            // Try PATCH first (most backends prefer PATCH for partial updates)
            // Fallback to PUT if PATCH fails
            let response: AxiosResponse<any>;
            try {
                response = await axiosInstance.patch(`${this.endpoint}/${id}`, data);
                if (import.meta.env.DEV) {
                    console.log('✅ Used PATCH method for update');
                }
            } catch (patchError: any) {
                // If PATCH fails with 405, try PUT
                if (patchError?.response?.status === 405) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ PATCH method not allowed (405), trying PUT instead');
                    }
                    response = await axiosInstance.put(`${this.endpoint}/${id}`, data);
                    if (import.meta.env.DEV) {
                        console.log('✅ Used PUT method for update');
                    }
                } else {
                    throw patchError;
                }
            }
            
            if (import.meta.env.DEV) {
                console.log('✅ Tag updated successfully:', {
                    fullResponse: response.data,
                    responseData: response.data?.data,
                    statusCode: response.status,
                });
            }

            // Handle different response structures
            let tag: Tag | null = null;
            
            // Check for nested data structure: { data: { id, name, ... } }
            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data) {
                tag = response.data.data;
            }
            // Check for direct tag object: { id, name, ... }
            else if (response.data && typeof response.data === 'object' && 'id' in response.data && !response.data.data) {
                tag = response.data;
            }

            if (!tag) {
                if (import.meta.env.DEV) {
                    console.warn('⚠️ Could not parse tag from response, but status is 200. Will refetch to get updated data.');
                }
                // If we can't parse the response but got a 200, assume success
                // The query refetch will get the correct data
                if (response.status === 200 || response.status === 201) {
                    return this.normalizeTag({
                        id: id,
                        name: (data as UpdateTagRequest).name || '',
                        status: 'active',
                    });
                }
                throw new Error('Unexpected response structure from API');
            }

            return this.normalizeTag(tag);
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Tag update failed:', {
                    error,
                    id,
                    endpoint: `${this.endpoint}/${id}`,
                    fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}/${id}`,
                    status: error?.response?.status,
                    statusText: error?.response?.statusText,
                    responseData: error?.response?.data,
                    requestData: data,
                });
            }
            throw error;
        }
    }

    /**
     * Deletes a tag
     * @param id - Tag ID
     * @returns Promise with void
     */
    async delete(id: string): Promise<void> {
        await axiosInstance.delete(`${this.endpoint}/${id}`);
    }

    /**
     * Activates a tag
     * @param id - Tag ID
     * @returns Promise with updated tag
     */
    async activate(id: string): Promise<Tag> {
        if (import.meta.env.DEV) {
            console.log('📤 Activating tag:', {
                id,
                endpoint: `${this.endpoint}/${id}`,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}/${id}`,
            });
        }

        try {
            // Try PATCH first with capitalized "Active" (same pattern as evaluation-criteria which works)
            // Fallback to PUT if PATCH fails
            let response: AxiosResponse<any>;
            
            try {
                // Try PATCH with capitalized status first (matches working evaluation-criteria pattern)
                response = await axiosInstance.patch(
                    `${this.endpoint}/${id}`,
                    { status: 'Active' }
                );
                if (import.meta.env.DEV) {
                    console.log('✅ Used PATCH method for activate with capitalized Active');
                }
            } catch (patchError: any) {
                const patchStatus = patchError?.response?.status;
                
                // If PATCH fails with 405, try PUT
                if (patchStatus === 405 || patchStatus === 403) {
                    if (import.meta.env.DEV) {
                        console.warn(`⚠️ PATCH method failed (${patchStatus}) for activate, trying PUT instead`);
                    }
                    try {
                        // Try PUT with capitalized status
                        response = await axiosInstance.put(
                            `${this.endpoint}/${id}`,
                            { status: 'Active' }
                        );
                        if (import.meta.env.DEV) {
                            console.log('✅ Used PUT method for activate with capitalized Active');
                        }
                    } catch (putError: any) {
                        const putStatus = putError?.response?.status;
                        // If PUT also fails, try lowercase as fallback
                        if (putStatus === 400 || putStatus === 422) {
                            if (import.meta.env.DEV) {
                                console.warn(`⚠️ PUT with capitalized failed (${putStatus}), trying PATCH with lowercase "active"`);
                            }
                            try {
                                response = await axiosInstance.patch(
                                    `${this.endpoint}/${id}`,
                                    { status: 'active' }
                                );
                                if (import.meta.env.DEV) {
                                    console.log('✅ Used PATCH with lowercase active for activate');
                                }
                            } catch (lowercaseError: any) {
                                if (import.meta.env.DEV) {
                                    console.error('❌ All methods failed for activate:', {
                                        patchCapitalized: patchStatus,
                                        putCapitalized: putStatus,
                                        patchLowercase: lowercaseError?.response?.status,
                                        finalError: lowercaseError,
                                    });
                                }
                                throw lowercaseError;
                            }
                        } else {
                            throw putError;
                        }
                    }
                } else {
                    // If PATCH error is not 405/403, throw it
                    throw patchError;
                }
            }

            if (import.meta.env.DEV) {
                console.log('✅ Tag activated successfully:', {
                    fullResponse: response.data,
                    responseData: response.data?.data,
                    statusCode: response.status,
                });
            }

            // Handle different response structures
            let tag: any = null;
            
            // Check for nested data structure: { data: { id, name, ... } }
            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data) {
                tag = response.data.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed tag from response.data.data (activate):', tag);
                }
            }
            // Check for direct tag object: { id, name, ... }
            else if (response.data && typeof response.data === 'object' && 'id' in response.data && !response.data.data) {
                tag = response.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed tag from direct response.data (activate):', tag);
                }
            }
            // Check for array response (shouldn't happen for single tag, but handle it)
            else if (Array.isArray(response.data) && response.data.length > 0) {
                tag = response.data[0];
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed tag from array response (activate):', tag);
                }
            }

            if (!tag) {
                if (import.meta.env.DEV) {
                    console.warn('⚠️ Could not parse tag from activate response, but status is 200. Will refetch to get updated data.');
                }
                // If we can't parse the response but got a 200, assume success
                // The query refetch will get the correct data
                if (response.status === 200 || response.status === 201) {
                    const fallbackTag = this.normalizeTag({
                        id: id,
                        name: '',
                        status: 'active',
                    });
                    if (import.meta.env.DEV) {
                        console.log('⚠️ Returning fallback tag with active status:', fallbackTag);
                    }
                    return fallbackTag;
                }
                throw new Error('Unexpected response structure from API');
            }

            // Check what the backend actually returned BEFORE forcing the status
            const backendStatus = tag.status || 'inactive';
            const normalizedBackendStatus = this.normalizeStatus(backendStatus);
            const backendStatusCorrect = normalizedBackendStatus === TagStatus.ACTIVE;

            // Normalize the tag but force ACTIVE status
            // IMPORTANT: Don't normalize first, force the status directly to avoid normalization issues
            const normalizedTag: Tag & { _backendStatusCorrect?: boolean } = {
                ...this.normalizeTag(tag),
                status: TagStatus.ACTIVE, // Force ACTIVE status - don't trust backend response
                _backendStatusCorrect: backendStatusCorrect, // Flag to indicate if backend returned correct status
            };
            
            if (import.meta.env.DEV) {
                console.log('✅ Forced ACTIVE status in activate response:', {
                    backendStatus: backendStatus,
                    normalizedBackendStatus: normalizedBackendStatus,
                    backendStatusCorrect: backendStatusCorrect,
                    forcedStatus: normalizedTag.status,
                    fullTag: normalizedTag,
                });
            }
            
            return normalizedTag;
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Tag activation failed:', {
                    error,
                    id,
                    status: error?.response?.status,
                    responseData: error?.response?.data,
                });
            }
            throw error;
        }
    }

    /**
     * Deactivates a tag
     * @param id - Tag ID
     * @returns Promise with updated tag
     */
    async deactivate(id: string): Promise<Tag> {
        if (import.meta.env.DEV) {
            console.log('📤 Deactivating tag:', {
                id,
                endpoint: `${this.endpoint}/${id}`,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}/${id}`,
            });
        }

        try {
            // Try PATCH first with capitalized "Inactive" (same pattern as evaluation-criteria which works)
            // Fallback to PUT if PATCH fails
            let response: AxiosResponse<any>;
            
            try {
                // Try PATCH with capitalized status first (matches working evaluation-criteria pattern)
                response = await axiosInstance.patch(
                    `${this.endpoint}/${id}`,
                    { status: 'Inactive' }
                );
                if (import.meta.env.DEV) {
                    console.log('✅ Used PATCH method for deactivate with capitalized Inactive');
                }
            } catch (patchError: any) {
                const patchStatus = patchError?.response?.status;
                
                // If PATCH fails with 405, try PUT
                if (patchStatus === 405 || patchStatus === 403) {
                    if (import.meta.env.DEV) {
                        console.warn(`⚠️ PATCH method failed (${patchStatus}) for deactivate, trying PUT instead`);
                    }
                    try {
                        // Try PUT with capitalized status
                        response = await axiosInstance.put(
                            `${this.endpoint}/${id}`,
                            { status: 'Inactive' }
                        );
                        if (import.meta.env.DEV) {
                            console.log('✅ Used PUT method for deactivate with capitalized Inactive');
                        }
                    } catch (putError: any) {
                        const putStatus = putError?.response?.status;
                        // If PUT also fails, try lowercase as fallback
                        if (putStatus === 400 || putStatus === 422) {
                            if (import.meta.env.DEV) {
                                console.warn(`⚠️ PUT with capitalized failed (${putStatus}), trying PATCH with lowercase "inactive"`);
                            }
                            try {
                                response = await axiosInstance.patch(
                                    `${this.endpoint}/${id}`,
                                    { status: 'inactive' }
                                );
                                if (import.meta.env.DEV) {
                                    console.log('✅ Used PATCH with lowercase inactive for deactivate');
                                }
                            } catch (lowercaseError: any) {
                                if (import.meta.env.DEV) {
                                    console.error('❌ All methods failed for deactivate:', {
                                        patchCapitalized: patchStatus,
                                        putCapitalized: putStatus,
                                        patchLowercase: lowercaseError?.response?.status,
                                        finalError: lowercaseError,
                                    });
                                }
                                throw lowercaseError;
                            }
                        } else {
                            throw putError;
                        }
                    }
                } else {
                    // If PATCH error is not 405/403, throw it
                    throw patchError;
                }
            }

            if (import.meta.env.DEV) {
                console.log('✅ Tag deactivated successfully:', {
                    fullResponse: response.data,
                    responseData: response.data?.data,
                    statusCode: response.status,
                    responseKeys: response.data ? Object.keys(response.data) : [],
                    rawStatus: response.data?.status || response.data?.data?.status,
                });
            }

            // Handle different response structures
            let tag: any = null;
            
            // Check for nested data structure: { data: { id, name, ... } }
            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data) {
                tag = response.data.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed tag from response.data.data:', tag, 'Status:', tag.status);
                }
            }
            // Check for direct tag object: { id, name, ... }
            else if (response.data && typeof response.data === 'object' && 'id' in response.data && !response.data.data) {
                tag = response.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed tag from direct response.data:', tag, 'Status:', tag.status);
                }
            }
            // Check for array response (shouldn't happen for single tag, but handle it)
            else if (Array.isArray(response.data) && response.data.length > 0) {
                tag = response.data[0];
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed tag from array response:', tag, 'Status:', tag.status);
                }
            }

            if (!tag) {
                if (import.meta.env.DEV) {
                    console.warn('⚠️ Could not parse tag from deactivate response, but status is 200. Will refetch to get updated data.', {
                        responseData: response.data,
                        responseDataType: typeof response.data,
                    });
                }
                // If we can't parse the response but got a 200, assume success
                // The query refetch will get the correct data
                if (response.status === 200 || response.status === 201) {
                    const fallbackTag = this.normalizeTag({
                        id: id,
                        name: '',
                        status: 'inactive',
                    });
                    if (import.meta.env.DEV) {
                        console.log('⚠️ Returning fallback tag with inactive status:', fallbackTag);
                    }
                    return fallbackTag;
                }
                throw new Error('Unexpected response structure from API');
            }

            // Check what the backend actually returned BEFORE forcing the status
            const backendStatus = tag.status || 'active';
            const normalizedBackendStatus = this.normalizeStatus(backendStatus);
            const backendStatusCorrect = normalizedBackendStatus === TagStatus.INACTIVE;

            // Normalize the tag but force INACTIVE status
            // IMPORTANT: Don't normalize first, force the status directly to avoid normalization issues
            const normalizedTag: Tag & { _backendStatusCorrect?: boolean } = {
                ...this.normalizeTag(tag),
                status: TagStatus.INACTIVE, // Force INACTIVE status - don't trust backend response
                _backendStatusCorrect: backendStatusCorrect, // Flag to indicate if backend returned correct status
            };
            
            if (import.meta.env.DEV) {
                console.log('✅ Forced INACTIVE status in deactivate response:', {
                    backendStatus: backendStatus,
                    normalizedBackendStatus: normalizedBackendStatus,
                    backendStatusCorrect: backendStatusCorrect,
                    forcedStatus: normalizedTag.status,
                    fullTag: normalizedTag,
                });
            }
            
            return normalizedTag;
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Tag deactivation failed:', {
                    error,
                    id,
                    status: error?.response?.status,
                    responseData: error?.response?.data,
                });
            }
            throw error;
        }
    }
}

export const tagService = new TagService();

