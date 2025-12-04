/**
 * User form validation schemas
 * Provides Yup validation schemas for user management forms
 */
import * as Yup from 'yup';
import { yupStringMinMax, yupEmail, yupOneOf } from './yup.helpers';
import type { UserRole } from '@features/users/types/user.types';

/**
 * Validation schema for creating a new user
 * Validates all required fields: firstName, lastName, email, and role
 * Uses validators from @utils/validators through yup helpers
 */
export const createUserSchema = Yup.object({
    firstName: yupStringMinMax(
        2,
        50,
        'minLength',
        'maxLength',
        'users.firstNameRequired'
    ).trim(),
    lastName: yupStringMinMax(
        2,
        50,
        'minLength',
        'maxLength',
        'users.lastNameRequired'
    ).trim(),
    email: yupEmail('users.emailRequired', 'users.emailInvalid')
        .trim()
        .lowercase(),
    role: yupOneOf(
        ['ADMIN', 'RFP_MANAGER'] as UserRole[],
        'users.roleRequired'
    ),
});

/**
 * Validation schema for editing user role
 * Only validates the role field (used in edit mode)
 */
export const updateUserRoleSchema = Yup.object({
    role: yupOneOf(
        ['ADMIN', 'RFP_MANAGER'] as UserRole[],
        'users.roleRequired'
    ),
});

/**
 * Type inference for create user form data
 */
export type CreateUserFormData = Yup.InferType<typeof createUserSchema>;

/**
 * Type inference for update user role form data
 */
export type UpdateUserRoleFormData = Yup.InferType<typeof updateUserRoleSchema>;

