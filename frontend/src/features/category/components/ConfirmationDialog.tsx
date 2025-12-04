/**
 * Confirmation Dialog Component
 * Reusable confirmation dialog for activate, deactivate, and delete actions
 */
import React from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Typography,
    Button,
    Box,
} from '@mui/material';

/**
 * Props for ConfirmationDialog component
 */
export interface ConfirmationDialogProps {
    /**
     * Whether the dialog is open
     */
    open: boolean;
    /**
     * Dialog title
     */
    title: string;
    /**
     * Confirmation message
     */
    message: string;
    /**
     * Text for the confirm button
     */
    confirmText: string;
    /**
     * Color of the confirm button
     */
    confirmColor?: 'error' | 'success' | 'warning' | 'primary';
    /**
     * Handler for confirming the action
     */
    onConfirm: () => void;
    /**
     * Handler for canceling the action
     */
    onCancel: () => void;
    /**
     * Whether the action is in progress
     */
    loading?: boolean;
}

/**
 * Get button colors based on confirm color
 */
const getButtonColors = (color: 'error' | 'success' | 'warning' | 'primary') => {
    switch (color) {
        case 'error':
            return {
                default: '#EF4444',
                hover: '#DC2626',
            };
        case 'success':
            return {
                default: '#10B981',
                hover: '#059669',
            };
        case 'warning':
            return {
                default: '#F59E0B',
                hover: '#D97706',
            };
        case 'primary':
            return {
                default: '#3B82F6',
                hover: '#2563EB',
            };
    }
};

/**
 * Confirmation Dialog Component
 * @param props - Component props
 * @returns JSX Element
 */
export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
    open,
    title,
    message,
    confirmText,
    confirmColor = 'error',
    onConfirm,
    onCancel,
    loading = false,
}) => {
    const buttonColors = getButtonColors(confirmColor);

    return (
        <Dialog
            open={open}
            onClose={onCancel}
            maxWidth="sm"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: '12px',
                    boxShadow: '0 10px 40px rgba(0, 0, 0, 0.1)',
                },
            }}
            BackdropProps={{
                sx: {
                    backdropFilter: 'blur(8px)',
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                },
            }}
        >
            <DialogTitle
                sx={{
                    fontSize: '1.25rem',
                    fontWeight: 600,
                    color: '#111827',
                    pb: 2,
                    pt: 3,
                }}
            >
                {title}
            </DialogTitle>
            <DialogContent sx={{ pb: 3 }}>
                <Typography
                    sx={{
                        fontSize: '0.95rem',
                        color: '#6B7280',
                        lineHeight: 1.6,
                    }}
                >
                    {message}
                </Typography>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 3, gap: 1.5 }}>
                <Button
                    onClick={onCancel}
                    disabled={loading}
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
                    onClick={onConfirm}
                    disabled={loading}
                    variant="contained"
                    sx={{
                        textTransform: 'none',
                        bgcolor: buttonColors.default,
                        color: 'white',
                        borderRadius: '8px',
                        px: 3,
                        py: 1,
                        fontSize: '0.95rem',
                        fontWeight: 500,
                        boxShadow: 'none',
                        '&:hover': {
                            bgcolor: buttonColors.hover,
                            boxShadow: 'none',
                        },
                        '&:disabled': {
                            bgcolor: '#D1D5DB',
                            color: '#9CA3AF',
                        },
                    }}
                >
                    {loading ? 'Processing...' : confirmText}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default ConfirmationDialog;

