/**
 * Category Management Types
 * Type definitions for Category Management feature
 */

/**
 * Category status enum
 */
export enum CategoryStatus {
    ACTIVE = 'active',
    INACTIVE = 'inactive',
}

/**
 * Category entity interface
 */
export interface Category {
    id: string;
    name: string;
    status: CategoryStatus;
    created_at?: string;
    updated_at?: string;
    project_count?: number;
}

/**
 * Create category request payload
 */
export interface CreateCategoryRequest {
    name: string;
}

/**
 * Update category request payload
 */
export interface UpdateCategoryRequest {
    name: string;
}

/**
 * Category form data
 */
export interface CategoryFormData {
    name: string;
}

