/**
 * Yup validation helpers
 * Provides i18n-aware validation utilities for Yup schemas
 * Integrates with existing validators from @utils/validators
 */
import * as Yup from 'yup';
import i18n from '../i18n/i18n.config';
import { validateEmail, validateMinLength, validateMaxLength, isRequired } from '@utils/validators';

/**
 * Get translated validation message
 * @param key - Translation key in validation namespace
 * @param params - Optional parameters for interpolation
 * @returns Translated message
 */
const getValidationMessage = (key: string, params?: Record<string, unknown>): string => {
    return i18n.t(key, { ns: 'validation', ...params });
};

/**
 * Creates a Yup string schema with i18n support for required validation
 * Uses isRequired from @utils/validators for validation logic
 * @param fieldKey - Translation key for the field (e.g., 'users.firstNameRequired')
 * @returns Yup string schema
 */
export const yupString = (fieldKey?: string) => {
    const schema = Yup.string();
    if (fieldKey) {
        return schema.test(
            'required',
            getValidationMessage(fieldKey),
            (value) => isRequired(value)
        );
    }
    return schema;
};

/**
 * Creates a Yup email schema with i18n support
 * Uses validateEmail from @utils/validators
 * @param requiredKey - Translation key for required message
 * @param invalidKey - Translation key for invalid email message
 * @returns Yup string schema
 */
export const yupEmail = (requiredKey?: string, invalidKey: string = 'email') => {
    let schema = Yup.string();
    
    if (requiredKey) {
        schema = schema.required(getValidationMessage(requiredKey));
    }
    
    return schema.test(
        'email',
        getValidationMessage(invalidKey),
        (value) => !value || validateEmail(value)
    );
};

/**
 * Creates a Yup string schema with min length validation
 * Uses validateMinLength from @utils/validators
 * @param min - Minimum length
 * @param minKey - Translation key for min length message (supports {{count}} interpolation)
 * @param requiredKey - Optional translation key for required message
 * @returns Yup string schema
 */
export const yupStringMin = (min: number, minKey: string = 'minLength', requiredKey?: string) => {
    let schema = Yup.string();
    
    if (requiredKey) {
        schema = schema.required(getValidationMessage(requiredKey));
    }
    
    return schema.test(
        'min',
        getValidationMessage(minKey, { count: min }),
        (value) => !value || validateMinLength(value, min)
    );
};

/**
 * Creates a Yup string schema with max length validation
 * Uses validateMaxLength from @utils/validators
 * @param max - Maximum length
 * @param maxKey - Translation key for max length message (supports {{count}} interpolation)
 * @param requiredKey - Optional translation key for required message
 * @returns Yup string schema
 */
export const yupStringMax = (max: number, maxKey: string = 'maxLength', requiredKey?: string) => {
    let schema = Yup.string();
    
    if (requiredKey) {
        schema = schema.required(getValidationMessage(requiredKey));
    }
    
    return schema.test(
        'max',
        getValidationMessage(maxKey, { count: max }),
        (value) => !value || validateMaxLength(value, max)
    );
};

/**
 * Creates a Yup string schema with min and max length validation
 * Uses validateMinLength and validateMaxLength from @utils/validators
 * @param min - Minimum length
 * @param max - Maximum length
 * @param minKey - Translation key for min length message
 * @param maxKey - Translation key for max length message
 * @param requiredKey - Optional translation key for required message
 * @returns Yup string schema
 */
export const yupStringMinMax = (
    min: number,
    max: number,
    minKey: string = 'minLength',
    maxKey: string = 'maxLength',
    requiredKey?: string
) => {
    let schema = Yup.string();
    
    if (requiredKey) {
        schema = schema.required(getValidationMessage(requiredKey));
    }
    
    return schema
        .test(
            'min',
            getValidationMessage(minKey, { count: min }),
            (value) => !value || validateMinLength(value, min)
        )
        .test(
            'max',
            getValidationMessage(maxKey, { count: max }),
            (value) => !value || validateMaxLength(value, max)
        );
};

/**
 * Creates a Yup string schema with oneOf validation (for enums/selects)
 * @param values - Array of allowed values
 * @param requiredKey - Translation key for required message
 * @param invalidKey - Optional translation key for invalid value message (defaults to requiredKey)
 * @returns Yup string schema
 */
export const yupOneOf = (values: string[], requiredKey: string, invalidKey?: string) => {
    let schema = Yup.string().required(getValidationMessage(requiredKey));
    
    const invalidMessage = invalidKey ? getValidationMessage(invalidKey) : getValidationMessage(requiredKey);
    
    return schema.oneOf(values, invalidMessage);
};

/**
 * Helper to get validation message directly
 * @param key - Translation key
 * @param params - Optional parameters
 * @returns Translated message
 */
export const getYupValidationMessage = (key: string, params?: Record<string, unknown>): string => {
    return getValidationMessage(key, params);
};

