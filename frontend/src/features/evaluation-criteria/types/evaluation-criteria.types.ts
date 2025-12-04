/**
 * Evaluation Criteria Management Types
 * Type definitions for Evaluation Criteria Management feature
 */

/**
 * Evaluation Criteria status enum
 */
export enum EvaluationCriteriaStatus {
    ACTIVE = 'active',
    INACTIVE = 'inactive',
}

/**
 * Evaluation Criteria entity interface
 */
export interface EvaluationCriterion {
    id: string;
    name: string;
    systemPrompt: string;
    status: EvaluationCriteriaStatus;
    createdAt?: string;
    updatedAt?: string;
    updated_at?: string;
}

/**
 * Create evaluation criteria request payload
 */
export interface CreateEvaluationCriteriaRequest {
    name: string;
    systemPrompt: string;
}

/**
 * Update evaluation criteria request payload
 */
export interface UpdateEvaluationCriteriaRequest {
    name?: string;
    systemPrompt: string;
}

/**
 * Evaluation Criteria form data
 */
export interface EvaluationCriteriaFormData {
    name: string;
    systemPrompt: string;
}

