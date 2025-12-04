/**
 * Tag Management Types
 * Type definitions for Tag Management feature
 */

/**
 * Tag status enum
 */
export enum TagStatus {
    ACTIVE = 'active',
    INACTIVE = 'inactive',
}

/**
 * Tag creator type enum
 */
export enum TagCreatorType {
    SUPER_ADMIN = 'Super Admin',
    PROJECT_MANAGER = 'Project Manager',
}

/**
 * Tag entity interface
 */
export interface Tag {
    id: string;
    name: string;
    status: TagStatus;
    createdBy: TagCreatorType;
    dateCreated: string;
    createdAt?: string;
    updatedAt?: string;
    updated_at?: string;
    proposals_count?: number;
}

/**
 * Create tag request payload
 */
export interface CreateTagRequest {
    name: string;
}

/**
 * Update tag request payload
 */
export interface UpdateTagRequest {
    name: string;
}

/**
 * Tag form data
 */
export interface TagFormData {
    name: string;
}

