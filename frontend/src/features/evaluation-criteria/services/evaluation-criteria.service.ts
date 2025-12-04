/**
 * Evaluation Criteria Service
 * Handles all API operations related to evaluation criteria
 */
import { AxiosResponse } from 'axios';
import { axiosInstance } from '@core/config/axios.config';
import { ApiResponse, QueryParams } from '@core/types';
import {
    EvaluationCriterion,
    CreateEvaluationCriteriaRequest,
    UpdateEvaluationCriteriaRequest,
    EvaluationCriteriaStatus,
} from '../types/evaluation-criteria.types';

/**
 * Evaluation Criteria Service class
 * Handles all API operations for evaluation criteria
 */
export class EvaluationCriteriaService {
    private endpoint = '/evaluation-criteria';

    /**
     * Normalizes status value from backend to frontend format
     * Backend may return "Active"/"Inactive", frontend expects "active"/"inactive"
     */
    private normalizeStatus(status: string): EvaluationCriteriaStatus {
        const normalized = status.toLowerCase();
        return normalized === 'active' ? EvaluationCriteriaStatus.ACTIVE : EvaluationCriteriaStatus.INACTIVE;
    }

    /**
     * Normalizes a criterion object to ensure status is in correct format
     */
    private normalizeCriterion(criterion: any): EvaluationCriterion {
        const normalized = {
            id: criterion.id,
            name: criterion.name,
            systemPrompt: criterion.system_prompt || criterion.prompt || criterion.systemPrompt || '',
            status: this.normalizeStatus(criterion.status || 'active'),
            createdAt: criterion.createdAt || criterion.created_at,
            updatedAt: criterion.updatedAt || criterion.updated_at,
            updated_at: criterion.updated_at || criterion.updatedAt,
        };

        if (import.meta.env.DEV) {
            console.log('🔧 normalizeCriterion:', {
                original: criterion,
                normalized: normalized,
                updated_at_original: criterion.updated_at,
                updated_at_normalized: normalized.updated_at,
            });
        }

        return normalized;
    }

    /**
     * Fetches all evaluation criteria
     * @param params - Query parameters
     * @returns Promise with array of criteria
     */
    async getAll(params?: QueryParams): Promise<EvaluationCriterion[]> {
        if (import.meta.env.DEV) {
            console.log('📤 Fetching evaluation criteria:', {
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
                console.log('✅ Evaluation criteria fetched successfully:', response.data);
            }

            let criteria: EvaluationCriterion[] = [];

            // Handle paginated response structure: { evaluation_criteria: [], total: number, page: number, page_size: number }
            if (response.data?.evaluation_criteria && Array.isArray(response.data.evaluation_criteria)) {
                criteria = response.data.evaluation_criteria;
            }
            // Handle alternative paginated structure: { criteria: [], total: number, page: number, page_size: number }
            else if (response.data?.criteria && Array.isArray(response.data.criteria)) {
                criteria = response.data.criteria;
            }
            // Handle standard ApiResponse structure: { data: [] }
            else if (response.data?.data && Array.isArray(response.data.data)) {
                criteria = response.data.data;
            }
            // Handle direct array response
            else if (Array.isArray(response.data)) {
                criteria = response.data;
            }

            // Map backend field names to frontend field names and normalize
            return criteria.map((criterion: any) => this.normalizeCriterion(criterion));
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Fetch evaluation criteria failed:', {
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
     * Fetches a single criterion by ID
     * @param id - Criterion ID
     * @returns Promise with criterion
     */
    async getById(id: string): Promise<EvaluationCriterion> {
        const response: AxiosResponse<ApiResponse<EvaluationCriterion>> =
            await axiosInstance.get(`${this.endpoint}/${id}`);
        return response.data.data;
    }

    /**
     * Creates a new evaluation criterion
     * @param data - Criterion data
     * @returns Promise with created criterion
     */
    async create(data: CreateEvaluationCriteriaRequest): Promise<EvaluationCriterion> {
        if (import.meta.env.DEV) {
            console.log('📤 Creating evaluation criterion:', {
                endpoint: this.endpoint,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}`,
                data,
            });
        }

        try {
            // Backend expects "system_prompt" (with underscore) not "systemPrompt" or "prompt"
            const requestPayload = {
                name: data.name,
                system_prompt: data.systemPrompt, // Map systemPrompt to system_prompt for backend
            };
            
            if (import.meta.env.DEV) {
                console.log('📤 Request payload (mapped):', {
                    original: data,
                    mapped: requestPayload,
                    payloadString: JSON.stringify(requestPayload, null, 2),
                    nameLength: requestPayload.name?.length,
                    promptLength: requestPayload.system_prompt?.length,
                });
            }
            
            const response: AxiosResponse<any> = await axiosInstance.post(this.endpoint, requestPayload);
            
            if (import.meta.env.DEV) {
                console.log('✅ Evaluation criterion created successfully:', {
                    fullResponse: response.data,
                    responseData: response.data?.data,
                    statusCode: response.status,
                });
            }

            // Handle different response structures
            let criterion: any = null;
            
            // Check for nested data structure: { data: { id, name, ... } }
            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data && 'name' in response.data.data) {
                criterion = response.data.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed criterion from response.data.data:', criterion);
                }
            }
            // Check for direct criterion object: { id, name, ... }
            else if (response.data && typeof response.data === 'object' && 'id' in response.data && 'name' in response.data && !response.data.data) {
                criterion = response.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed criterion from direct response.data:', criterion);
                }
            }
            // Check for paginated response with criterion: { criterion: { id, name, ... } }
            else if (response.data?.criterion && typeof response.data.criterion === 'object' && 'id' in response.data.criterion && 'name' in response.data.criterion) {
                criterion = response.data.criterion;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed criterion from response.data.criterion:', criterion);
                }
            }

            if (!criterion) {
                if (import.meta.env.DEV) {
                    console.error('❌ Unexpected response structure:', {
                        responseData: response.data,
                        responseDataType: typeof response.data,
                        hasData: !!response.data?.data,
                        dataType: typeof response.data?.data,
                        hasDirectCriterion: response.data && typeof response.data === 'object' && 'id' in response.data && 'name' in response.data,
                        hasCriterionField: !!response.data?.criterion,
                        allKeys: response.data ? Object.keys(response.data) : [],
                    });
                }
                throw new Error('Unexpected response structure from API');
            }

            // Map backend field names to frontend field names and normalize
            const mappedCriterion = this.normalizeCriterion(criterion);

            if (import.meta.env.DEV) {
                console.log('✅ Mapped criterion (system_prompt/prompt -> systemPrompt):', {
                    original: criterion,
                    mapped: mappedCriterion,
                });
            }

            return mappedCriterion;
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Evaluation criterion creation failed:', {
                    error,
                    endpoint: this.endpoint,
                    fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}`,
                    status: error?.response?.status,
                    statusText: error?.response?.statusText,
                    responseData: error?.response?.data,
                    responseDataString: JSON.stringify(error?.response?.data, null, 2),
                    responseErrors: error?.response?.data?.errors,
                    responseDetail: error?.response?.data?.detail,
                    responseMessage: error?.response?.data?.message,
                    requestData: data,
                    requestPayload: {
                        name: data.name,
                        prompt: data.systemPrompt,
                    },
                    requestPayloadString: JSON.stringify({
                        name: data.name,
                        prompt: data.systemPrompt,
                    }, null, 2),
                });
            }
            
            // Enhance error message with backend validation errors
            if (error?.response?.status === 422 || error?.response?.status === 400) {
                const responseData = error?.response?.data;
                
                // Try different error formats
                let errorMessages: string[] = [];
                
                // Format 1: { errors: { field: ["message"] } }
                if (responseData?.errors && typeof responseData.errors === 'object') {
                    errorMessages = Object.entries(responseData.errors)
                        .flatMap(([field, messages]: [string, any]) => 
                            Array.isArray(messages) 
                                ? messages.map((msg: string) => `${field}: ${msg}`)
                                : [`${field}: ${messages}`]
                        );
                }
                // Format 2: { detail: [...] } (FastAPI validation errors)
                else if (responseData?.detail && Array.isArray(responseData.detail)) {
                    errorMessages = responseData.detail.map((err: any) => {
                        if (typeof err === 'string') return err;
                        if (err?.msg) return `${err.loc?.join('.') || 'field'}: ${err.msg}`;
                        return JSON.stringify(err);
                    });
                }
                // Format 3: { detail: string }
                else if (responseData?.detail && typeof responseData.detail === 'string') {
                    errorMessages = [responseData.detail];
                }
                // Format 4: { message: string }
                else if (responseData?.message) {
                    errorMessages = [responseData.message];
                }
                
                if (errorMessages.length > 0) {
                    const enhancedError = new Error(errorMessages.join(', '));
                    (enhancedError as any).response = error.response;
                    throw enhancedError;
                }
                
                // If we couldn't parse errors but have response data, show the full response
                if (responseData && Object.keys(responseData).length > 0) {
                    const fullResponseError = new Error(
                        `Validation failed: ${JSON.stringify(responseData, null, 2)}`
                    );
                    (fullResponseError as any).response = error.response;
                    throw fullResponseError;
                }
            }
            
            throw error;
        }
    }

    /**
     * Updates an existing criterion
     * @param id - Criterion ID
     * @param data - Updated criterion data
     * @returns Promise with updated criterion
     */
    async update(id: string, data: Partial<EvaluationCriterion> | UpdateEvaluationCriteriaRequest): Promise<EvaluationCriterion> {
        if (import.meta.env.DEV) {
            console.log('📤 Updating evaluation criterion:', {
                id,
                endpoint: `${this.endpoint}/${id}`,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}/${id}`,
                originalData: data,
            });
        }

        try {
            // Backend expects "system_prompt" (with underscore) not "systemPrompt" or "prompt"
            const requestPayload: any = {};
            
            // Handle name if provided
            if ('name' in data && data.name !== undefined) {
                requestPayload.name = data.name;
            }
            
            // Handle systemPrompt/system_prompt/prompt
            if ('systemPrompt' in data) {
                requestPayload.system_prompt = data.systemPrompt; // Map systemPrompt to system_prompt
            } else if ('system_prompt' in data) {
                requestPayload.system_prompt = (data as any).system_prompt;
            } else if ('prompt' in data) {
                requestPayload.system_prompt = (data as any).prompt; // Also handle "prompt" for backward compatibility
            } else {
                // If it's a partial update, copy other fields (but map systemPrompt to system_prompt)
                Object.assign(requestPayload, data);
                if (requestPayload.systemPrompt) {
                    requestPayload.system_prompt = requestPayload.systemPrompt;
                    delete requestPayload.systemPrompt;
                }
            }

            if (import.meta.env.DEV) {
                console.log('📤 Request payload (mapped):', {
                    original: data,
                    mapped: requestPayload,
                });
            }

            // Try PATCH first (most backends prefer PATCH for partial updates)
            // Fallback to PUT if PATCH fails
            let response: AxiosResponse<any>;
            try {
                response = await axiosInstance.patch(`${this.endpoint}/${id}`, requestPayload);
                if (import.meta.env.DEV) {
                    console.log('✅ Used PATCH method for update');
                }
            } catch (patchError: any) {
                // If PATCH fails with 405, try PUT
                if (patchError?.response?.status === 405) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ PATCH method not allowed (405), trying PUT instead');
                    }
                    response = await axiosInstance.put(`${this.endpoint}/${id}`, requestPayload);
                    if (import.meta.env.DEV) {
                        console.log('✅ Used PUT method for update');
                    }
                } else {
                    throw patchError;
                }
            }
            
            if (import.meta.env.DEV) {
                console.log('✅ Evaluation criterion updated successfully:', {
                    fullResponse: response.data,
                    responseData: response.data?.data,
                    statusCode: response.status,
                });
            }

            // Handle different response structures
            let criterion: any = null;
            
            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data && 'name' in response.data.data) {
                criterion = response.data.data;
            } else if (response.data && typeof response.data === 'object' && 'id' in response.data && 'name' in response.data && !response.data.data) {
                criterion = response.data;
            } else if (response.data?.criterion && typeof response.data.criterion === 'object' && 'id' in response.data.criterion && 'name' in response.data.criterion) {
                criterion = response.data.criterion;
            }

            if (!criterion) {
                throw new Error('Unexpected response structure from API');
            }

            // Map backend field names to frontend field names and normalize
            return this.normalizeCriterion(criterion);
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Evaluation criterion update failed:', {
                    error,
                    id,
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
     * Deletes an evaluation criterion
     * @param id - Criterion ID
     * @returns Promise with void
     */
    async delete(id: string): Promise<void> {
        await axiosInstance.delete(`${this.endpoint}/${id}`);
    }

    /**
     * Activates an evaluation criterion
     * @param id - Criterion ID
     * @returns Promise with updated criterion
     */
    async activate(id: string): Promise<EvaluationCriterion> {
        if (import.meta.env.DEV) {
            console.log('📤 Activating evaluation criterion:', {
                id,
                endpoint: `${this.endpoint}/${id}`,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}/${id}`,
            });
        }

        try {
            // Try PATCH first with capitalized "Active" (backend expects capitalized per JSON_QUICK_REFERENCE.md)
            let response: AxiosResponse<any>;
            try {
                response = await axiosInstance.patch(`${this.endpoint}/${id}`, { status: 'Active' });
                if (import.meta.env.DEV) {
                    console.log('✅ Used PATCH method for activate with capitalized Active');
                }
            } catch (patchError: any) {
                // If PATCH fails with 405, try PUT
                if (patchError?.response?.status === 405) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ PATCH method not allowed (405) for activate, trying PUT instead');
                    }
                    try {
                        response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'Active' });
                        if (import.meta.env.DEV) {
                            console.log('✅ Used PUT method for activate with capitalized Active');
                        }
                    } catch (putError: any) {
                        // If PUT also fails with 405, try lowercase active
                        if (putError?.response?.status === 405) {
                            if (import.meta.env.DEV) {
                                console.warn('⚠️ PUT also failed with 405, trying PATCH with lowercase "active"');
                            }
                            try {
                                response = await axiosInstance.patch(`${this.endpoint}/${id}`, { status: 'active' });
                                if (import.meta.env.DEV) {
                                    console.log('✅ Used PATCH with lowercase active for activate');
                                }
                            } catch (lowercaseError: any) {
                                if (import.meta.env.DEV) {
                                    console.error('❌ All methods failed for activate:', {
                                        patchError: patchError?.response?.status,
                                        putError: putError?.response?.status,
                                        lowercaseError: lowercaseError?.response?.status,
                                    });
                                }
                                throw lowercaseError;
                            }
                        } else {
                            throw putError;
                        }
                    }
                } else {
                    throw patchError;
                }
            }

            // Ensure response is defined
            if (!response) {
                throw new Error('No response received from activate API');
            }

            if (import.meta.env.DEV) {
                console.log('✅ Evaluation criterion activated successfully:', {
                    fullResponse: response.data,
                    responseData: response.data?.data,
                    statusCode: response.status,
                });
            }

            // Handle response
            let criterion: any = null;
            
            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data && 'name' in response.data.data) {
                criterion = response.data.data;
            } else if (response.data && typeof response.data === 'object' && 'id' in response.data && 'name' in response.data && !response.data.data) {
                criterion = response.data;
            } else if (response.data?.criterion && typeof response.data.criterion === 'object' && 'id' in response.data.criterion && 'name' in response.data.criterion) {
                criterion = response.data.criterion;
            }

            if (!criterion) {
                if (response.status === 200 || response.status === 201) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ Could not parse criterion from response, but status is 200. Creating minimal criterion object.');
                    }
                    return {
                        id: id,
                        name: '',
                        systemPrompt: '',
                        status: EvaluationCriteriaStatus.ACTIVE,
                        _backendStatusCorrect: false, // Flag to indicate we couldn't verify backend status
                    } as EvaluationCriterion & { _backendStatusCorrect?: boolean };
                }
                throw new Error('Unexpected response structure from API');
            }

            // Check what the backend actually returned BEFORE forcing the status
            const backendStatus = criterion.status || 'inactive';
            const normalizedBackendStatus = this.normalizeStatus(backendStatus);
            const backendStatusCorrect = normalizedBackendStatus === EvaluationCriteriaStatus.ACTIVE;

            // Map backend field names and normalize, but force ACTIVE status
            // IMPORTANT: Don't normalize first, force the status directly to avoid normalization issues
            const mappedCriterion: EvaluationCriterion & { _backendStatusCorrect?: boolean } = {
                id: criterion.id,
                name: criterion.name,
                systemPrompt: criterion.system_prompt || criterion.prompt || criterion.systemPrompt || '',
                status: EvaluationCriteriaStatus.ACTIVE, // Force ACTIVE status - don't trust backend response
                createdAt: criterion.createdAt || criterion.created_at,
                updatedAt: criterion.updatedAt || criterion.updated_at,
                updated_at: criterion.updated_at || criterion.updatedAt,
                _backendStatusCorrect: backendStatusCorrect, // Flag to indicate if backend returned correct status
            };
            
            if (import.meta.env.DEV) {
                console.log('✅ Forced ACTIVE status in activate response:', {
                    backendStatus: backendStatus,
                    normalizedBackendStatus: normalizedBackendStatus,
                    backendStatusCorrect: backendStatusCorrect,
                    forcedStatus: mappedCriterion.status,
                    fullCriterion: mappedCriterion,
                });
            }
            
            return mappedCriterion;
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Evaluation criterion activation failed:', {
                    error,
                    id,
                    status: error?.response?.status,
                    statusText: error?.response?.statusText,
                    responseData: error?.response?.data,
                });
            }
            throw error;
        }
    }

    /**
     * Deactivates an evaluation criterion
     * @param id - Criterion ID
     * @returns Promise with updated criterion
     */
    async deactivate(id: string): Promise<EvaluationCriterion> {
        if (import.meta.env.DEV) {
            console.log('📤 Deactivating evaluation criterion:', {
                id,
                endpoint: `${this.endpoint}/${id}`,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}/${id}`,
            });
        }

        try {
            // Try PATCH first with capitalized "Inactive" (backend expects capitalized per JSON_QUICK_REFERENCE.md)
            let response: AxiosResponse<any>;
            try {
                response = await axiosInstance.patch(`${this.endpoint}/${id}`, { status: 'Inactive' });
                if (import.meta.env.DEV) {
                    console.log('✅ Used PATCH method for deactivate with capitalized Inactive');
                }
            } catch (patchError: any) {
                // If PATCH fails with 405, try PUT
                if (patchError?.response?.status === 405) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ PATCH method not allowed (405) for deactivate, trying PUT instead');
                    }
                    try {
                        response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'Inactive' });
                        if (import.meta.env.DEV) {
                            console.log('✅ Used PUT method for deactivate with capitalized Inactive');
                        }
                    } catch (putError: any) {
                        // If PUT also fails with 405, try lowercase inactive
                        if (putError?.response?.status === 405) {
                            if (import.meta.env.DEV) {
                                console.warn('⚠️ PUT also failed with 405, trying PATCH with lowercase "inactive"');
                            }
                            try {
                                response = await axiosInstance.patch(`${this.endpoint}/${id}`, { status: 'inactive' });
                                if (import.meta.env.DEV) {
                                    console.log('✅ Used PATCH with lowercase inactive for deactivate');
                                }
                            } catch (lowercaseError: any) {
                                if (import.meta.env.DEV) {
                                    console.error('❌ All methods failed for deactivate:', {
                                        patchError: patchError?.response?.status,
                                        putError: putError?.response?.status,
                                        lowercaseError: lowercaseError?.response?.status,
                                    });
                                }
                                throw lowercaseError;
                            }
                        } else {
                            throw putError;
                        }
                    }
                } else {
                    throw patchError;
                }
            }

            // Ensure response is defined
            if (!response) {
                throw new Error('No response received from deactivate API');
            }

            if (import.meta.env.DEV) {
                console.log('✅ Evaluation criterion deactivated successfully:', {
                    fullResponse: response.data,
                    responseData: response.data?.data,
                    statusCode: response.status,
                });
            }

            // Handle response
            let criterion: any = null;
            
            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data && 'name' in response.data.data) {
                criterion = response.data.data;
            } else if (response.data && typeof response.data === 'object' && 'id' in response.data && 'name' in response.data && !response.data.data) {
                criterion = response.data;
            } else if (response.data?.criterion && typeof response.data.criterion === 'object' && 'id' in response.data.criterion && 'name' in response.data.criterion) {
                criterion = response.data.criterion;
            }

            if (!criterion) {
                if (response.status === 200 || response.status === 201) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ Could not parse criterion from response, but status is 200. Creating minimal criterion object.');
                    }
                    return {
                        id: id,
                        name: '',
                        systemPrompt: '',
                        status: EvaluationCriteriaStatus.INACTIVE,
                        _backendStatusCorrect: false, // Flag to indicate we couldn't verify backend status
                    } as EvaluationCriterion & { _backendStatusCorrect?: boolean };
                }
                throw new Error('Unexpected response structure from API');
            }

            // Check what the backend actually returned BEFORE forcing the status
            const backendStatus = criterion.status || 'active';
            const normalizedBackendStatus = this.normalizeStatus(backendStatus);
            const backendStatusCorrect = normalizedBackendStatus === EvaluationCriteriaStatus.INACTIVE;

            // Map backend field names and normalize, but force INACTIVE status
            // IMPORTANT: Don't normalize first, force the status directly to avoid normalization issues
            const mappedCriterion: EvaluationCriterion & { _backendStatusCorrect?: boolean } = {
                id: criterion.id,
                name: criterion.name,
                systemPrompt: criterion.system_prompt || criterion.prompt || criterion.systemPrompt || '',
                status: EvaluationCriteriaStatus.INACTIVE, // Force INACTIVE status - don't trust backend response
                createdAt: criterion.createdAt || criterion.created_at,
                updatedAt: criterion.updatedAt || criterion.updated_at,
                updated_at: criterion.updated_at || criterion.updatedAt,
                _backendStatusCorrect: backendStatusCorrect, // Flag to indicate if backend returned correct status
            };
            
            if (import.meta.env.DEV) {
                console.log('✅ Forced INACTIVE status in deactivate response:', {
                    backendStatus: backendStatus,
                    normalizedBackendStatus: normalizedBackendStatus,
                    backendStatusCorrect: backendStatusCorrect,
                    forcedStatus: mappedCriterion.status,
                    fullCriterion: mappedCriterion,
                });
            }
            
            return mappedCriterion;
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Evaluation criterion deactivation failed:', {
                    error,
                    id,
                    status: error?.response?.status,
                    statusText: error?.response?.statusText,
                    responseData: error?.response?.data,
                });
            }
            throw error;
        }
    }

    /**
     * Searches evaluation criteria by name
     * @param searchTerm - Search term
     * @returns Promise with filtered criteria
     */
    async search(searchTerm: string): Promise<EvaluationCriterion[]> {
        return await this.getAll({ search: searchTerm });
    }
}

export const evaluationCriteriaService = new EvaluationCriteriaService();

