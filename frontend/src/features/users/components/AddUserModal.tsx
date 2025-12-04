/**
 * Add/Edit User Modal Component
 * Reusable modal dialog for adding or editing a user
 */
import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    Box,
    Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { ValidationError } from 'yup';
import CloseIcon from '@mui/icons-material/Close';
import { TextField, Select, Button, IconButton } from '@components/wrappers';
import { UserRole, User } from '../types/user.types';
import { createUserSchema, updateUserRoleSchema } from '@core/validation';

export interface AddUserFormData {
    firstName: string;
    lastName: string;
    email: string;
    role: UserRole | '';
}

export interface AddUserModalProps {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: AddUserFormData) => void | Promise<void>;
    loading?: boolean;
    isEdit?: boolean;
    userData?: User | null;
}

/**
 * Add/Edit User Modal Component
 * @param props - Component props
 * @returns JSX Element
 */
export const AddUserModal: React.FC<AddUserModalProps> = ({
    open,
    onClose,
    onSubmit,
    loading = false,
    isEdit = false,
    userData = null,
}) => {
    const { t } = useTranslation('common');
    const [formData, setFormData] = useState<AddUserFormData>({
        firstName: '',
        lastName: '',
        email: '',
        role: '',
    });

    const [errors, setErrors] = useState<Partial<Record<keyof AddUserFormData, string>>>({});

    // Populate form when in edit mode and userData is available
    useEffect(() => {
        if (isEdit && userData && open) {
            setFormData({
                firstName: userData.firstName,
                lastName: userData.lastName,
                email: userData.email,
                role: userData.role,
            });
        } else if (!isEdit && open) {
            // Reset form for add mode
            setFormData({
                firstName: '',
                lastName: '',
                email: '',
                role: '',
            });
        }
        // Clear errors when modal opens
        if (open) {
            setErrors({});
        }
    }, [isEdit, userData, open]);

    // Role options for the select dropdown
    const roleOptions = [
        { value: 'ADMIN', label: t('users.filters.admin') },
        { value: 'RFP_MANAGER', label: t('users.filters.rfpManager') },
    ];

    const handleChange = (field: keyof AddUserFormData) => (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement> | { target: { value: unknown } }
    ) => {
        const value = typeof e.target.value === 'string' ? e.target.value : '';
        setFormData((prev) => ({ ...prev, [field]: value }));
        // Clear error when user starts typing
        if (errors[field]) {
            setErrors((prev) => ({ ...prev, [field]: undefined }));
        }
    };

    /**
     * Validates form data using Yup schema
     * @returns Promise that resolves to true if valid, false otherwise
     */
    const validateForm = async (): Promise<boolean> => {
        try {
            const schema = isEdit ? updateUserRoleSchema : createUserSchema;
            await schema.validate(formData, { abortEarly: false });
            setErrors({});
            return true;
        } catch (error) {
            if (error instanceof ValidationError) {
                // Yup validation error
                const newErrors: Partial<Record<keyof AddUserFormData, string>> = {};

                error.inner.forEach((err) => {
                    if (err.path) {
                        newErrors[err.path as keyof AddUserFormData] = err.message;
                    }
                });

                setErrors(newErrors);
            } else {
                // Fallback error handling
                console.error('Validation error:', error);
            }
            return false;
        }
    };

    const handleSubmit = async () => {
        const isValid = await validateForm();
        if (!isValid) {
            return;
        }

        try {
            await onSubmit(formData);
            // Reset form on successful submit
            setFormData({
                firstName: '',
                lastName: '',
                email: '',
                role: '',
            });
            setErrors({});
        } catch (error: any) {
            // Check if it's a 409 conflict error (email already exists)
            const isConflictError =
                error?.response?.status === 409 ||
                error?.status === 409 ||
                (error?.response?.data?.error_code === 'USER_ALREADY_EXISTS');

            if (isConflictError) {
                // Set inline validation error for email field
                setErrors((prev) => ({
                    ...prev,
                    email: 'Email already exists. Please use a different email.',
                }));
            } else {
                // For other errors, let parent component handle
                console.error('Error submitting user:', error);
            }
        }
    };

    const handleClose = () => {
        // Reset form when closing
        setFormData({
            firstName: '',
            lastName: '',
            email: '',
            role: '',
        });
        setErrors({});
        onClose();
    };

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            maxWidth="sm"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: '12px',
                    backgroundColor: 'white',
                    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.15)',
                },
            }}
            BackdropProps={{
                sx: {
                    backdropFilter: 'blur(8px)',
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                },
            }}
        >
            {/* Header */}
            <Box
                sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    pt: 3,
                    px: 3,
                    pb: 2,
                }}
            >
                <Typography
                    sx={{
                        fontSize: '1.5rem',
                        fontWeight: 600,
                        color: '#111827',
                    }}
                >
                    {isEdit ? 'Edit User Account' : 'Create New User'}
                </Typography>
                <IconButton
                    onClick={handleClose}
                    size="small"
                    sx={{
                        color: '#6B7280',
                        '&:hover': {
                            bgcolor: '#F3F4F6',
                        },
                    }}
                >
                    <CloseIcon />
                </IconButton>
            </Box>

            {/* Form Content */}
            <DialogContent sx={{ px: 3, pb: 3 }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                    {/* First Name */}
                    <Box>
                        <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, color: '#374151', mb: 0.75 }}>
                            First Name
                        </Typography>
                        <TextField
                            value={formData.firstName}
                            onChange={handleChange('firstName')}
                            fullWidth
                            variant="outlined"
                            error={!!errors.firstName}
                            helperText={errors.firstName}
                            placeholder="first name"
                            disabled={loading}
                            sx={{
                                '& .MuiOutlinedInput-root': {
                                    borderRadius: '8px',
                                    bgcolor: 'white',
                                    '& fieldset': {
                                        borderColor: '#D1D5DB',
                                    },
                                    '&:hover fieldset': {
                                        borderColor: '#3B82F6',
                                    },
                                    '&.Mui-focused fieldset': {
                                        borderColor: '#3B82F6',
                                        borderWidth: '2px',
                                    },
                                },
                            }}
                        />
                    </Box>

                    {/* Last Name */}
                    <Box>
                        <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, color: '#374151', mb: 0.75 }}>
                            Last Name
                        </Typography>
                        <TextField
                            value={formData.lastName}
                            onChange={handleChange('lastName')}
                            fullWidth
                            variant="outlined"
                            error={!!errors.lastName}
                            helperText={errors.lastName}
                            placeholder="last name"
                            disabled={loading}
                            sx={{
                                '& .MuiOutlinedInput-root': {
                                    borderRadius: '8px',
                                    bgcolor: 'white',
                                    '& fieldset': {
                                        borderColor: '#D1D5DB',
                                    },
                                    '&:hover fieldset': {
                                        borderColor: '#3B82F6',
                                    },
                                    '&.Mui-focused fieldset': {
                                        borderColor: '#3B82F6',
                                        borderWidth: '2px',
                                    },
                                },
                            }}
                        />
                    </Box>

                    {/* Email */}
                    <Box>
                        <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, color: '#374151', mb: 0.75 }}>
                            Email
                        </Typography>
                        <TextField
                            type="email"
                            value={formData.email}
                            onChange={handleChange('email')}
                            fullWidth
                            variant="outlined"
                            error={!!errors.email}
                            helperText={errors.email}
                            placeholder="johndoe@gmail.com"
                            disabled={loading}
                            sx={{
                                '& .MuiOutlinedInput-root': {
                                    borderRadius: '8px',
                                    bgcolor: 'white',
                                    '& fieldset': {
                                        borderColor: '#D1D5DB',
                                    },
                                    '&:hover fieldset': {
                                        borderColor: '#3B82F6',
                                    },
                                    '&.Mui-focused fieldset': {
                                        borderColor: '#3B82F6',
                                        borderWidth: '2px',
                                    },
                                },
                            }}
                        />
                    </Box>

                    {/* Role */}
                    <Box>
                        <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, color: '#374151', mb: 0.75 }}>
                            Role
                        </Typography>
                        <Select
                            value={formData.role}
                            onChange={handleChange('role')}
                            options={roleOptions}
                            error={!!errors.role}
                            helperText={errors.role}
                            disabled={loading}
                            sx={{
                                '& .MuiOutlinedInput-root': {
                                    borderRadius: '8px',
                                    bgcolor: 'white',
                                    '& fieldset': {
                                        borderColor: '#D1D5DB',
                                    },
                                    '&:hover fieldset': {
                                        borderColor: '#3B82F6',
                                    },
                                    '&.Mui-focused fieldset': {
                                        borderColor: '#3B82F6',
                                        borderWidth: '2px',
                                    },
                                },
                            }}
                        />
                    </Box>
                </Box>
            </DialogContent>

            {/* Action Buttons */}
            <Box
                sx={{
                    display: 'flex',
                    gap: 2,
                    px: 3,
                    pb: 3,
                }}
            >
                <Button
                    variant="outlined"
                    onClick={handleClose}
                    fullWidth
                    disabled={loading}
                    sx={{
                        borderRadius: '8px',
                        textTransform: 'none',
                        fontSize: '0.95rem',
                        fontWeight: 500,
                        py: 1.25,
                        borderColor: '#D1D5DB',
                        color: '#374151',
                        '&:hover': {
                            borderColor: '#9CA3AF',
                            bgcolor: '#F9FAFB',
                        },
                    }}
                >
                    Cancel
                </Button>
                <Button
                    variant="contained"
                    onClick={handleSubmit}
                    loading={loading}
                    fullWidth
                    sx={{
                        bgcolor: '#3B82F6',
                        color: 'white',
                        borderRadius: '8px',
                        textTransform: 'none',
                        fontSize: '0.95rem',
                        fontWeight: 500,
                        py: 1.25,
                        boxShadow: 'none',
                        '&:hover': {
                            bgcolor: '#2563EB',
                            boxShadow: 'none',
                        },
                        '&:disabled': {
                            bgcolor: '#D1D5DB',
                            color: '#9CA3AF',
                        },
                    }}
                >
                    {isEdit ? 'Update' : 'Create'}
                </Button>
            </Box>
        </Dialog>
    );
};

export default AddUserModal;
