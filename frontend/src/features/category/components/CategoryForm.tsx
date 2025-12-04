/**
 * Category Form Component
 * Form for creating and editing categories
 */
import React, { useEffect } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button, Box } from '@mui/material';
import { useFormik } from 'formik';
import * as yup from 'yup';
import { Category, CategoryFormData } from '../types/category.types';

/**
 * Category Form Props
 */
export interface CategoryFormProps {
    /**
     * Whether the dialog is open
     */
    open: boolean;
    /**
     * Category to edit (undefined for create mode)
     */
    category?: Category;
    /**
     * Handler for closing the dialog
     */
    onClose: () => void;
    /**
     * Handler for form submission
     */
    onSubmit: (data: CategoryFormData) => Promise<void>;
    /**
     * Whether the form is submitting
     */
    isSubmitting?: boolean;
}

/**
 * Validation schema
 */
const validationSchema = yup.object({
    name: yup
        .string()
        .required('Category name is required')
        .trim()
        .min(3, 'Category name must be at least 3 characters')
        .max(100, 'Category name must be less than 100 characters'),
});

/**
 * Category Form Component
 * @param props - Component props
 * @returns JSX Element
 */
export const CategoryForm: React.FC<CategoryFormProps> = ({
    open,
    category,
    onClose,
    onSubmit,
    isSubmitting = false,
}) => {
    const isEditMode = !!category;

    const formik = useFormik<CategoryFormData>({
        initialValues: {
            name: category?.name || '',
        },
        validationSchema,
        enableReinitialize: true,
        onSubmit: async (values, { setSubmitting, setFieldError }) => {
            try {
                await onSubmit(values);
                // Only close and reset if submission succeeds
                formik.resetForm();
                onClose();
            } catch (error: any) {
                setSubmitting(false);
                const status = error?.response?.status || error?.status;
                const errorDetail = error?.response?.data?.detail || error?.response?.data?.message || error?.message || '';
                const errorDetailLower = errorDetail.toLowerCase();
                
                // Check if it's a validation error (422 status) for minimum length
                const isValidationError = 
                    status === 422 &&
                    (errorDetailLower.includes('min') || 
                     errorDetailLower.includes('minimum') ||
                     errorDetailLower.includes('at least') ||
                     errorDetailLower.includes('3 character'));
                
                if (isValidationError) {
                    // Set inline validation error for minimum length
                    setFieldError('name', 'Category name must be at least 3 characters');
                    // Don't close modal, don't reset form - keep user's input
                    // Don't throw error - we've handled it inline
                    return; // Exit early to prevent any further processing
                } else {
                    // For other errors, let them propagate (they'll be handled by the hook/interceptor)
                    throw error;
                }
            }
        },
    });

    /**
     * Reset form when dialog closes
     */
    useEffect(() => {
        if (!open) {
            formik.resetForm();
        }
    }, [open]);

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="sm"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: '12px',
                    boxShadow: '0 10px 40px rgba(0, 0, 0, 0.1)',
                }
            }}
            BackdropProps={{
                sx: {
                    backdropFilter: 'blur(8px)',
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                },
            }}
        >
            <form onSubmit={formik.handleSubmit}>
                <DialogTitle sx={{
                    fontSize: '1.25rem',
                    fontWeight: 600,
                    color: '#111827',
                    pb: 2,
                    pt: 3,
                }}>
                    {isEditMode ? 'Edit Category' : 'Create Category'}
                </DialogTitle>
                <DialogContent sx={{ pb: 3 }}>
                    <Box sx={{ pt: 1 }}>
                        <TextField
                            fullWidth
                            id="name"
                            name="name"
                            placeholder="Enter category name"
                            value={formik.values.name}
                            onChange={formik.handleChange}
                            onBlur={formik.handleBlur}
                            error={formik.touched.name && Boolean(formik.errors.name)}
                            helperText={formik.touched.name && formik.errors.name}
                            disabled={isSubmitting}
                            autoFocus
                            required
                            sx={{
                                '& .MuiInputBase-root': {
                                    bgcolor: 'white',
                                    borderRadius: '8px',
                                    fontSize: '0.95rem',
                                    '& fieldset': {
                                        borderColor: '#D1D5DB',
                                        borderWidth: '1.5px',
                                    },
                                    '&:hover fieldset': {
                                        borderColor: '#9CA3AF',
                                    },
                                    '&.Mui-focused fieldset': {
                                        borderColor: '#3B82F6',
                                        borderWidth: '2px',
                                    },
                                    '&.Mui-error fieldset': {
                                        borderColor: '#EF4444',
                                    },
                                },
                                '& .MuiInputBase-input': {
                                    color: '#111827',
                                    py: 1.5,
                                    '&::placeholder': {
                                        color: '#9CA3AF',
                                        opacity: 1,
                                    },
                                },
                                '& .MuiFormHelperText-root': {
                                    fontSize: '0.85rem',
                                    mt: 1,
                                    ml: 0.5,
                                },
                            }}
                        />
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 3, gap: 1.5 }}>
                    <Button
                        onClick={onClose}
                        disabled={isSubmitting}
                        variant="outlined"
                        sx={{
                            textTransform: 'none',
                            color: '#6B7280',
                            borderColor: '#D1D5DB',
                            borderWidth: '1.5px',
                            borderRadius: '8px',
                            px: 3,
                            py: 1,
                            fontSize: '0.95rem',
                            fontWeight: 500,
                            '&:hover': {
                                bgcolor: '#F9FAFB',
                                borderColor: '#9CA3AF',
                                borderWidth: '1.5px',
                            },
                        }}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="contained"
                        disabled={isSubmitting}
                        sx={{
                            textTransform: 'none',
                            bgcolor: '#3B82F6',
                            color: 'white',
                            borderRadius: '8px',
                            px: 3,
                            py: 1,
                            fontSize: '0.95rem',
                            fontWeight: 500,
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
                        {isSubmitting ? 'Saving...' : isEditMode ? 'Update' : 'Create'}
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
};

export default CategoryForm;

