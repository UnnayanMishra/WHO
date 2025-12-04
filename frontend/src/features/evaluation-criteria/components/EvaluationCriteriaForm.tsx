/**
 * Evaluation Criteria Form Component
 * Form for creating and editing evaluation criteria
 */
import React, { useEffect, useRef } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button, Box, Typography } from '@mui/material';
import { useFormik } from 'formik';
import * as yup from 'yup';
import { EvaluationCriterion, EvaluationCriteriaFormData } from '../types/evaluation-criteria.types';

/**
 * Evaluation Criteria Form Props
 */
export interface EvaluationCriteriaFormProps {
    open: boolean;
    criterion?: EvaluationCriterion;
    onClose: () => void;
    onSubmit: (data: EvaluationCriteriaFormData) => Promise<void>;
    isSubmitting?: boolean;
}

/**
 * Validation schema
 */
const validationSchema = yup.object({
    name: yup
        .string()
        .required('Criteria name is required')
        .trim()
        .min(3, 'Criteria name must be at least 3 characters')
        .max(200, 'Criteria name must be less than 200 characters'),
    systemPrompt: yup
        .string()
        .required('System prompt is required')
        .trim()
        .min(10, 'System prompt must be at least 10 characters'),
});

/**
 * Evaluation Criteria Form Component
 */
export const EvaluationCriteriaForm: React.FC<EvaluationCriteriaFormProps> = ({
    open,
    criterion,
    onClose,
    onSubmit,
    isSubmitting = false,
}) => {
    const isEditMode = !!criterion;
    const promptFieldRef = useRef<HTMLInputElement>(null);

    const formik = useFormik<EvaluationCriteriaFormData>({
        initialValues: {
            name: criterion?.name || '',
            systemPrompt: criterion?.systemPrompt || '',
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
                     errorDetailLower.includes('3 character') ||
                     errorDetailLower.includes('10 character'));
                
                if (isValidationError) {
                    // Check which field has the validation error
                    if (errorDetailLower.includes('name') || errorDetailLower.includes('3 character')) {
                        setFieldError('name', 'Criteria name must be at least 3 characters');
                    } else if (errorDetailLower.includes('prompt') || errorDetailLower.includes('system') || errorDetailLower.includes('10 character')) {
                        setFieldError('systemPrompt', 'System prompt must be at least 10 characters');
                    } else {
                        // Generic validation error
                        if (errorDetailLower.includes('3')) {
                            setFieldError('name', 'Criteria name must be at least 3 characters');
                        } else if (errorDetailLower.includes('10')) {
                            setFieldError('systemPrompt', 'System prompt must be at least 10 characters');
                        }
                    }
                    // Don't close modal, don't reset form - keep user's input
                    // Don't throw error - we've handled it inline
                    return; // Exit early to prevent any further processing
                } else {
                    // For other errors, let them propagate (they'll be handled by the hook/interceptor)
                    if (import.meta.env.DEV) {
                        console.error('Form submission error:', error);
                    }
                    throw error;
                }
            }
        },
    });

    useEffect(() => {
        if (!open) {
            formik.resetForm();
        }
    }, [open]);

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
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
                    {isEditMode ? 'Edit Evaluation Criteria' : 'Create Evaluation Criteria'}
                </DialogTitle>
                <DialogContent sx={{ pb: 3 }}>
                    <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                        <Box>
                            <Typography sx={{
                                fontSize: '0.875rem',
                                fontWeight: 500,
                                color: '#374151',
                                mb: 1,
                            }}>
                                Criteria Name
                            </Typography>
                            <TextField
                                fullWidth
                                id="name"
                                name="name"
                                placeholder="Enter criteria name"
                                value={formik.values.name}
                                onChange={formik.handleChange}
                                onBlur={formik.handleBlur}
                                error={formik.touched.name && Boolean(formik.errors.name)}
                                helperText={formik.touched.name && formik.errors.name}
                                disabled={isSubmitting}
                                autoFocus={!isEditMode}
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
                        <Box>
                            <Typography sx={{
                                fontSize: '0.875rem',
                                fontWeight: 500,
                                color: '#374151',
                                mb: 1,
                            }}>
                                System Prompt
                            </Typography>
                            <TextField
                                fullWidth
                                id="systemPrompt"
                                name="systemPrompt"
                                placeholder="Enter system prompt for evaluation"
                                value={formik.values.systemPrompt}
                                onChange={formik.handleChange}
                                onBlur={formik.handleBlur}
                                error={formik.touched.systemPrompt && Boolean(formik.errors.systemPrompt)}
                                helperText={formik.touched.systemPrompt && formik.errors.systemPrompt}
                                disabled={isSubmitting}
                                multiline
                                rows={4}
                                inputRef={promptFieldRef}
                                autoFocus={isEditMode}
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

