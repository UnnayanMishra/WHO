/**
 * Category Service
 * Handles all API operations related to categories
 */
import { AxiosResponse } from 'axios';
import { axiosInstance } from '@core/config/axios.config';
import { ApiResponse, QueryParams } from '@core/types';
import { Category, CreateCategoryRequest, UpdateCategoryRequest, CategoryStatus } from '../types/category.types';

/**
 * Category Service class
 * Handles all API operations for categories
 */
export class CategoryService {
    private endpoint = '/categories';

    /**
     * Normalizes status value from backend to frontend format
     * Backend may return "Active"/"Inactive", frontend expects "active"/"inactive"
     */
    private normalizeStatus(status: string): CategoryStatus {
        if (!status) return CategoryStatus.ACTIVE;
        const normalized = status.toLowerCase();
        return normalized === 'active' ? CategoryStatus.ACTIVE : CategoryStatus.INACTIVE;
    }

    /**
     * Normalizes a category object to ensure status is in correct format
     * Keeps snake_case backend fields as-is
     */
    private normalizeCategory(category: any): Category {
        return {
            id: category.id,
            name: category.name,
            status: this.normalizeStatus(category.status || 'active'),
            created_at: category.created_at || category.createdAt,
            updated_at: category.updated_at || category.updatedAt,
            project_count: category.project_count || category.projectCount || 0,
        };
    }

    /**
     * Fetches all categories
     * @param params - Query parameters
     * @returns Promise with array of categories
     */
    async getAll(params?: QueryParams): Promise<Category[]> {
        if (import.meta.env.DEV) {
            console.log('📤 Fetching categories:', {
                endpoint: this.endpoint,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}`,
                params,
            });
        }

        try {
            const response: AxiosResponse<any> = await axiosInstance.get(this.endpoint, { params });

            if (import.meta.env.DEV) {
                console.log('✅ Categories fetched successfully:', response.data);
            }

            let categories: Category[] = [];

            // Handle nested ApiResponse structure: { data: { categories: [], total: number, page: number, page_size: number } }
            if (response.data?.data?.categories && Array.isArray(response.data.data.categories)) {
                categories = response.data.data.categories;
            }
            // Handle paginated response structure: { categories: [], total: number, page: number, page_size: number }
            else if (response.data?.categories && Array.isArray(response.data.categories)) {
                categories = response.data.categories;
            }
            // Handle standard ApiResponse structure: { data: [] }
            else if (response.data?.data && Array.isArray(response.data.data)) {
                categories = response.data.data;
            }
            // Handle direct array response
            else if (Array.isArray(response.data)) {
                categories = response.data;
            }

            // Normalize status for all categories
            return categories.map((category) => this.normalizeCategory(category));
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Fetch categories failed:', {
                    error,
                    endpoint: this.endpoint,
                    fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}`,
                    status: error?.response?.status,
                    responseData: error?.response?.data,
                });
            }
            // Re-throw error so React Query can handle it
            throw error;
        }
    }

    /**
     * Fetches a single category by ID
     * @param id - Category ID
     * @returns Promise with category
     */
    async getById(id: string): Promise<Category> {
        const response: AxiosResponse<ApiResponse<Category>> = await axiosInstance.get(`${this.endpoint}/${id}`);
        const category = response.data?.data || response.data;
        return this.normalizeCategory(category);
    }

    /**
     * Creates a new category
     * @param data - Category data
     * @returns Promise with created category
     */
    async create(data: CreateCategoryRequest): Promise<Category> {
        if (import.meta.env.DEV) {
            console.log('📤 Creating category:', {
                endpoint: this.endpoint,
                baseURL: axiosInstance.defaults.baseURL,
                fullURL: `${axiosInstance.defaults.baseURL}${this.endpoint}`,
                data,
            });
        }

        try {
            const response: AxiosResponse<any> = await axiosInstance.post(this.endpoint, data);

            if (import.meta.env.DEV) {
                console.log('✅ Category created successfully:', response.data);
            }

            // Handle different response structures
            let category: any = null;

            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data) {
                category = response.data.data;
            } else if (response.data && typeof response.data === 'object' && 'id' in response.data && !response.data.data) {
                category = response.data;
            }

            if (!category) {
                throw new Error('Unexpected response structure from API');
            }

            return this.normalizeCategory(category);
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Category creation failed:', {
                    error,
                    endpoint: this.endpoint,
                    status: error?.response?.status,
                    responseData: error?.response?.data,
                });
            }
            throw error;
        }
    }

    /**
     * Updates an existing category
     * @param id - Category ID
     * @param data - Updated category data
     * @returns Promise with updated category
     */
    async update(id: string, data: UpdateCategoryRequest): Promise<Category> {
        if (import.meta.env.DEV) {
            console.log('📤 Updating category:', {
                id,
                endpoint: `${this.endpoint}/${id}`,
                data,
            });
        }

        try {
            // Try PATCH first, fallback to PUT if PATCH fails
            let response: AxiosResponse<any>;
            try {
                response = await axiosInstance.patch(`${this.endpoint}/${id}`, data);
            } catch (patchError: any) {
                if (patchError?.response?.status === 405) {
                    response = await axiosInstance.put(`${this.endpoint}/${id}`, data);
                } else {
                    throw patchError;
                }
            }

            // Handle different response structures
            let category: any = null;

            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data) {
                category = response.data.data;
            } else if (response.data && typeof response.data === 'object' && 'id' in response.data && !response.data.data) {
                category = response.data;
            }

            if (!category) {
                throw new Error('Unexpected response structure from API');
            }

            return this.normalizeCategory(category);
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Category update failed:', {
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
     * Deletes a category
     * @param id - Category ID
     * @returns Promise with void
     */
    async delete(id: string): Promise<void> {
        await axiosInstance.delete(`${this.endpoint}/${id}`);
    }

    /**
     * Activates a category
     * @param id - Category ID
     * @returns Promise with updated category
     */
    async activate(id: string): Promise<Category> {
        if (import.meta.env.DEV) {
            console.log('📤 Activating category:', { id, endpoint: `${this.endpoint}/${id}` });
        }

        try {
            let response: AxiosResponse<any>;
            // Try lowercase first (most common format)
            try {
                response = await axiosInstance.patch(`${this.endpoint}/${id}`, { status: 'active' });
                if (import.meta.env.DEV) {
                    console.log('✅ Used PATCH with lowercase "active"');
                }
            } catch (patchError: any) {
                // If lowercase fails, try capitalized
                if (patchError?.response?.status === 400 || patchError?.response?.status === 422) {
                    try {
                        response = await axiosInstance.patch(`${this.endpoint}/${id}`, { status: 'Active' });
                        if (import.meta.env.DEV) {
                            console.log('✅ Used PATCH with capitalized "Active"');
                        }
                    } catch (capitalizedError: any) {
                        // If PATCH fails with 405, try PUT
                        if (capitalizedError?.response?.status === 405) {
                            try {
                                response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'active' });
                                if (import.meta.env.DEV) {
                                    console.log('✅ Used PUT with lowercase "active"');
                                }
                            } catch (putError: any) {
                                if (putError?.response?.status === 400 || putError?.response?.status === 422) {
                                    response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'Active' });
                                    if (import.meta.env.DEV) {
                                        console.log('✅ Used PUT with capitalized "Active"');
                                    }
                                } else {
                                    throw putError;
                                }
                            }
                        } else {
                            throw capitalizedError;
                        }
                    }
                } else if (patchError?.response?.status === 405) {
                    // If PATCH not allowed, try PUT
                    try {
                        response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'active' });
                        if (import.meta.env.DEV) {
                            console.log('✅ Used PUT with lowercase "active" (PATCH not allowed)');
                        }
                    } catch (putError: any) {
                        if (putError?.response?.status === 400 || putError?.response?.status === 422) {
                            response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'Active' });
                            if (import.meta.env.DEV) {
                                console.log('✅ Used PUT with capitalized "Active"');
                            }
                        } else {
                            throw putError;
                        }
                    }
                } else {
                    throw patchError;
                }
            }

            if (import.meta.env.DEV) {
                console.log('✅ Activate response received:', {
                    status: response.status,
                    responseData: response.data,
                    responseDataType: typeof response.data,
                });
            }

            let category: any = null;

            // Handle nested ApiResponse structure: { data: { id, name, status, ... } }
            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data) {
                category = response.data.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed category from response.data.data:', category);
                }
            }
            // Handle direct category object: { id, name, status, ... }
            else if (response.data && typeof response.data === 'object' && 'id' in response.data && !response.data.data) {
                category = response.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed category from direct response.data:', category);
                }
            }

            if (!category) {
                if (response.status === 200 || response.status === 201) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ Could not parse category from response, but status is 200. Creating minimal category.');
                    }
                    return {
                        id: id,
                        name: '',
                        status: CategoryStatus.ACTIVE,
                    } as Category;
                }
                throw new Error('Unexpected response structure from API');
            }

            // Log what backend actually returned
            const backendStatus = category.status;
            const normalizedBackendStatus = this.normalizeStatus(backendStatus || '');
            
            if (import.meta.env.DEV) {
                console.log('🔍 Backend response analysis (activate):', {
                    backendStatus,
                    normalizedBackendStatus,
                    expectedStatus: CategoryStatus.ACTIVE,
                    statusMatches: normalizedBackendStatus === CategoryStatus.ACTIVE,
                    fullCategory: category,
                });
            }

            // Force ACTIVE status - don't trust backend response
            // Get the name from the existing category in cache if available, or use response
            const normalizedCategory: Category = {
                id: category.id,
                name: category.name || '',
                status: CategoryStatus.ACTIVE, // Force ACTIVE status - ignore backend
                created_at: category.created_at || category.createdAt,
                updated_at: category.updated_at || category.updatedAt,
                project_count: category.project_count || category.projectCount || 0,
            };

            if (import.meta.env.DEV) {
                console.log('✅ Category activated - forced ACTIVE status:', {
                    backendReturned: backendStatus,
                    backendNormalized: normalizedBackendStatus,
                    forcedStatus: normalizedCategory.status,
                    category: normalizedCategory,
                });
            }

            return normalizedCategory;
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Category activation failed:', {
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
     * Deactivates a category
     * @param id - Category ID
     * @returns Promise with updated category
     */
    async deactivate(id: string): Promise<Category> {
        if (import.meta.env.DEV) {
            console.log('📤 Deactivating category:', { id, endpoint: `${this.endpoint}/${id}` });
        }

        try {
            let response: AxiosResponse<any>;
            // Try lowercase first (most common format)
            try {
                response = await axiosInstance.patch(`${this.endpoint}/${id}`, { status: 'inactive' });
                if (import.meta.env.DEV) {
                    console.log('✅ Used PATCH with lowercase "inactive"');
                }
            } catch (patchError: any) {
                // If lowercase fails, try capitalized
                if (patchError?.response?.status === 400 || patchError?.response?.status === 422) {
                    try {
                        response = await axiosInstance.patch(`${this.endpoint}/${id}`, { status: 'Inactive' });
                        if (import.meta.env.DEV) {
                            console.log('✅ Used PATCH with capitalized "Inactive"');
                        }
                    } catch (capitalizedError: any) {
                        // If PATCH fails with 405, try PUT
                        if (capitalizedError?.response?.status === 405) {
                            try {
                                response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'inactive' });
                                if (import.meta.env.DEV) {
                                    console.log('✅ Used PUT with lowercase "inactive"');
                                }
                            } catch (putError: any) {
                                if (putError?.response?.status === 400 || putError?.response?.status === 422) {
                                    response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'Inactive' });
                                    if (import.meta.env.DEV) {
                                        console.log('✅ Used PUT with capitalized "Inactive"');
                                    }
                                } else {
                                    throw putError;
                                }
                            }
                        } else {
                            throw capitalizedError;
                        }
                    }
                } else if (patchError?.response?.status === 405) {
                    // If PATCH not allowed, try PUT
                    try {
                        response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'inactive' });
                        if (import.meta.env.DEV) {
                            console.log('✅ Used PUT with lowercase "inactive" (PATCH not allowed)');
                        }
                    } catch (putError: any) {
                        if (putError?.response?.status === 400 || putError?.response?.status === 422) {
                            response = await axiosInstance.put(`${this.endpoint}/${id}`, { status: 'Inactive' });
                            if (import.meta.env.DEV) {
                                console.log('✅ Used PUT with capitalized "Inactive"');
                            }
                        } else {
                            throw putError;
                        }
                    }
                } else {
                    throw patchError;
                }
            }

            if (import.meta.env.DEV) {
                console.log('✅ Deactivate response received:', {
                    status: response.status,
                    responseData: response.data,
                    responseDataType: typeof response.data,
                });
            }

            let category: any = null;

            // Handle nested ApiResponse structure: { data: { id, name, status, ... } }
            if (response.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data) {
                category = response.data.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed category from response.data.data:', category);
                }
            }
            // Handle direct category object: { id, name, status, ... }
            else if (response.data && typeof response.data === 'object' && 'id' in response.data && !response.data.data) {
                category = response.data;
                if (import.meta.env.DEV) {
                    console.log('✅ Parsed category from direct response.data:', category);
                }
            }

            if (!category) {
                if (response.status === 200 || response.status === 201) {
                    if (import.meta.env.DEV) {
                        console.warn('⚠️ Could not parse category from response, but status is 200. Creating minimal category.');
                    }
                    return {
                        id: id,
                        name: '',
                        status: CategoryStatus.INACTIVE,
                    } as Category;
                }
                throw new Error('Unexpected response structure from API');
            }

            // Log what backend actually returned
            const backendStatus = category.status;
            const normalizedBackendStatus = this.normalizeStatus(backendStatus || '');
            
            if (import.meta.env.DEV) {
                console.log('🔍 Backend response analysis (deactivate):', {
                    backendStatus,
                    normalizedBackendStatus,
                    expectedStatus: CategoryStatus.INACTIVE,
                    statusMatches: normalizedBackendStatus === CategoryStatus.INACTIVE,
                    fullCategory: category,
                });
            }

            // Force INACTIVE status - don't trust backend response
            const normalizedCategory: Category = {
                id: category.id,
                name: category.name || '',
                status: CategoryStatus.INACTIVE, // Force INACTIVE status - ignore backend
                created_at: category.created_at || category.createdAt,
                updated_at: category.updated_at || category.updatedAt,
                project_count: category.project_count || category.projectCount || 0,
            };

            if (import.meta.env.DEV) {
                console.log('✅ Category deactivated - forced INACTIVE status:', {
                    backendReturned: backendStatus,
                    backendNormalized: normalizedBackendStatus,
                    forcedStatus: normalizedCategory.status,
                    category: normalizedCategory,
                });
            }

            return normalizedCategory;
        } catch (error: any) {
            if (import.meta.env.DEV) {
                console.error('❌ Category deactivation failed:', {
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

export const categoryService = new CategoryService();

