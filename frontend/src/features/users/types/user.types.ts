/**
 * User entity types and enums
 * Provides strong typing for the User Management feature
 */

export type UserRole = 'ADMIN' | 'RFP_MANAGER';

export type UserStatus = 'Active' | 'Inactive';

/**
 * User entity returned by the API
 */
export interface User {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: UserRole;
    status: UserStatus;
}

/**
 * Filter state for querying users
 */
export interface UserFilters {
    /**
     * Free-text search across firstName, lastName, or role
     */
    query?: string;
    /**
     * Filter by role (ADMIN, RFP_MANAGER, or '' for all roles)
     */
    role?: 'ADMIN' | 'RFP_MANAGER' | '';
}

/**
 * Sortable fields for users list
 */
export type UserSortableField = 'firstName' | 'lastName' | 'role';

