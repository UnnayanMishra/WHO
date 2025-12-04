/**
 * User service for server communication
 * Functional and composable structure without class boilerplate
 */
import { axiosInstance } from '@core/config/axios.config';
import { PaginatedResponse, QueryParams } from '@core/types';
import { User } from '../types/user.types';

/**
 * Raw user returned by backend
 */
interface ApiUser {
    id: string;
    email: string;
    first_name: string;
    last_name: string;
    role: 'ADMIN' | 'RFP_MANAGER' | 'admin' | 'rfp_manager'; // Backend returns uppercase, but support both for compatibility
    status: 'active' | 'inactive';
    created_at: string;
    updated_at: string;
    last_login_at: string | null;
    azure_ad_object_id: string | null;
    created_by: string | null;
    updated_by: string | null;
    deleted_at: string | null;
    is_email_verified: boolean;
}

/**
 * Search user interface for user search functionality
 */
export interface SearchUser {
    id: string;
    email: string;
    first_name?: string;
    last_name?: string;
    name?: string;
    role?: string;
}


/**
 * Type guard to check if response is ApiUsersResponse (array with pagination)
 */
function isApiUsersResponse(data: any): data is ApiUsersResponse {
    return Array.isArray(data);
}

/**
 * Map UI sort fields to backend fields
 */
function normalizeSortField(sortBy?: string): string | undefined {
    if (!sortBy) return undefined;
    if (sortBy === 'firstName') return 'first_name';
    if (sortBy === 'lastName') return 'last_name';
    if (['first_name', 'last_name', 'email', 'role', 'status', 'created_at'].includes(sortBy)) {
        return sortBy;
    }
    return undefined;
}

/**
 * Build backend query parameters from UI query params
 */
function buildUsersQuery(params?: QueryParams) {
    const query: Record<string, any> = {
        page: params?.pageNumber ?? 1,
        page_size: params?.pageSize ?? 20,
        sort_by: normalizeSortField(params?.sortBy),
        sort_order: params?.sortOrder,
        search: params?.search || undefined,
    };

    // Add role filter if provided in filters
    // Backend expects ADMIN or RFP_MANAGER in query parameters
    if (params?.filters && typeof params.filters === 'object' && 'role' in params.filters) {
        const roleFilter = params.filters.role;
        if (roleFilter === 'ADMIN' || roleFilter === 'RFP_MANAGER') {
            query.role = roleFilter;
        }
    }

    return query;
}

/**
 * Map backend user to UI view model
 */
function mapApiUser(user: ApiUser): User {
    return {
        id: user.id,
        firstName: user.first_name || '',
        lastName: user.last_name || '',
        email: user.email,
        // Map backend roles to UI display roles
        // Backend returns ADMIN/RFP_MANAGER (uppercase), but handle both formats for compatibility
        role: (user.role === 'ADMIN' || user.role === 'admin' ? 'ADMIN' : 'RFP_MANAGER') as User['role'],
        // Map backend status string to UI display status
        status: user.status === 'active' ? 'Active' : 'Inactive',
    };
}

/**
 * Map backend pagination envelope into app's standard PaginatedResponse
 * Handles both array response and wrapped response structures
 */
function mapUsersResponse(
    usersArray: ApiUser[],
    pagination?: { page?: number; page_size?: number; total?: number; total_pages?: number }
): PaginatedResponse<User> {
    return {
        items: usersArray.map(mapApiUser),
        totalCount: pagination?.total ?? usersArray.length,
        pageNumber: pagination?.page ?? 1,
        pageSize: pagination?.page_size ?? usersArray.length,
        totalPages: pagination?.total_pages ?? 1,
    };
}

/**
 * User service — simple functional API layer
 */
export const userService = {
    /**
     * Fetch users with server-side pagination, sorting, and search
     */
    async getAll(params?: QueryParams): Promise<PaginatedResponse<User>> {
        const response = await axiosInstance.get<any>('/users', {
            params: buildUsersQuery(params),
        });

        // Backend returns array of users with pagination metadata
        // Response structure: array of users + pagination fields at root or in wrapper
        const data = response.data;

        // Handle different response structures
        let usersArray: ApiUser[];
        let pagination: { page?: number; page_size?: number; total?: number; total_pages?: number } | undefined;

        if (isApiUsersResponse(data)) {
            // Response is directly an array (ApiUsersResponse)
            usersArray = data;
            // Pagination might be in response headers or separate fields
            // Check if pagination fields exist at root level
            if ('page' in data || 'total' in data) {
                pagination = {
                    page: data.page,
                    page_size: data.page_size,
                    total: data.total,
                    total_pages: data.total_pages,
                };
            }
        } else if (data?.data && Array.isArray(data.data)) {
            // Response is wrapped: { data: [...], page, total, ... }
            usersArray = data.data;
            pagination = {
                page: data.page,
                page_size: data.page_size,
                total: data.total,
                total_pages: data.total_pages,
            };
        } else if (data?.items && Array.isArray(data.items)) {
            // Response is wrapped: { items: [...], page, total, ... }
            usersArray = data.items;
            pagination = {
                page: data.page,
                page_size: data.page_size,
                total: data.total,
                total_pages: data.total_pages,
            };
        } else {
            // Fallback: assume data is the array
            usersArray = Array.isArray(data) ? data : [];
        }

        // Extract pagination from response if not already extracted
        if (!pagination && typeof data === 'object' && !Array.isArray(data)) {
            pagination = {
                page: data.page,
                page_size: data.page_size,
                total: data.total,
                total_pages: data.total_pages,
            };
        }

        return mapUsersResponse(usersArray, pagination);
    },

    /**
     * Fetch a single user by ID
     * @param userId - The user ID to fetch
     * @returns Promise with the user
     */
    async getById(userId: string): Promise<User> {
        const response = await axiosInstance.get<ApiUser>(`/users/${userId}`);
        return mapApiUser(response.data);
    },

    /**
     * Create a new user
     * @param data - User data with firstName, lastName, email, and role
     * @param sendWelcomeEmail - Whether to send welcome email (default: true)
     * @returns Promise with the created user
     */
    async create(
        data: {
            firstName: string;
            lastName: string;
            email: string;
            role: 'ADMIN' | 'RFP_MANAGER';
        },
        sendWelcomeEmail: boolean = true
    ): Promise<User> {
        // Backend expects ADMIN or RFP_MANAGER (uppercase) in request body
        // Map UI field names to backend field names
        const requestBody = {
            email: data.email,
            first_name: data.firstName,
            last_name: data.lastName,
            role: data.role, // Send uppercase directly
            status: 'active', // Set status to active by default for new users
        };

        const response = await axiosInstance.post<ApiUser>('/users', requestBody, {
            params: {
                send_welcome_email: sendWelcomeEmail,
            },
        });

        return mapApiUser(response.data);
    },

    /**
     * Update user
     * @param userId - The user ID to update
     * @param data - User data to update (firstName, lastName, email, role)
     * @returns Promise with the updated user
     */
    async update(
        userId: string,
        data: {
            firstName?: string;
            lastName?: string;
            email?: string;
            role?: 'ADMIN' | 'RFP_MANAGER';
        }
    ): Promise<User> {
        // Map UI field names to backend field names
        const requestBody: Record<string, any> = {};

        if (data.firstName !== undefined) {
            requestBody.first_name = data.firstName;
        }
        if (data.lastName !== undefined) {
            requestBody.last_name = data.lastName;
        }
        if (data.email !== undefined) {
            requestBody.email = data.email;
        }
        if (data.role !== undefined) {
            requestBody.role = data.role;
        }

        const response = await axiosInstance.patch<ApiUser>(`/users/${userId}`, requestBody);

        return mapApiUser(response.data);
    },

    /**
     * Update user role
     * @param userId - The user ID to update
     * @param role - The new role ('ADMIN' or 'RFP_MANAGER')
     * @returns Promise with the updated user
     */
    async updateRole(userId: string, role: 'ADMIN' | 'RFP_MANAGER'): Promise<User> {
        // Backend expects ADMIN or RFP_MANAGER (uppercase) in request body
        const response = await axiosInstance.patch<ApiUser>(`/users/${userId}`, {
            role: role, // Send uppercase directly
        });

        return mapApiUser(response.data);
    },

    /**
     * Update user status (Active/Inactive)
     * @param userId - The user ID to update
     * @param status - The new status ('Active' or 'Inactive')
     * @returns Promise with the updated user
     */
    async updateStatus(userId: string, status: 'Active' | 'Inactive'): Promise<User> {
        // Map UI status to backend status
        const backendStatus = status === 'Active' ? 'active' : 'inactive';

        const response = await axiosInstance.patch<ApiUser>(`/users/${userId}`, {
            status: backendStatus,
        });

        return mapApiUser(response.data);
    },

    /**
     * Search users by email or name
     * Uses the /users endpoint with search parameter
     * @param searchQuery - Search query string
     * @returns Promise with array of search users
     */
    async searchUsers(searchQuery: string): Promise<SearchUser[]> {
        const params: Record<string, any> = {
            page: 1,
            page_size: 20,
            sort_by: 'created_at',
            sort_order: 'desc',
            include_deleted: false,
        };

        // Add search query if provided
        if (searchQuery && searchQuery.trim()) {
            params.search = searchQuery.trim();
        }

        const response = await axiosInstance.get<any>('/users', { params });

        // Handle different response structures
        let usersArray: ApiUser[] = [];

        // Case 1: Response has items array (PaginatedUsersResponse)
        if (response.data?.items && Array.isArray(response.data.items)) {
            usersArray = response.data.items;
        }
        // Case 2: Response is directly an array
        else if (Array.isArray(response.data)) {
            usersArray = response.data;
        }
        // Case 3: Response is wrapped in data property
        else if (response.data?.data && Array.isArray(response.data.data)) {
            usersArray = response.data.data;
        }

        // Map API users to SearchUser format
        return usersArray.map((user) => ({
            id: user.id,
            email: user.email,
            first_name: user.first_name,
            last_name: user.last_name,
            name: `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email,
            role: user.role,
        }));
    },

    /**
     * Delete a user
     * @param userId - The user ID to delete
     * @returns Promise that resolves when user is deleted
     */
    async delete(userId: string): Promise<void> {
        await axiosInstance.delete(`/users/${userId}`);
    },
};
