/**
 * Success Modal Component
 * Displays a centered modal with success message that auto-closes
 */
import React, { useEffect } from 'react';
import { Dialog, Box, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

interface SuccessModalProps {
    open: boolean;
    message: string;
    onClose: () => void;
    autoCloseDuration?: number; // in milliseconds
}

/**
 * Success Modal Component
 * @param props - Component props
 * @returns JSX Element
 */
export const SuccessModal: React.FC<SuccessModalProps> = ({
    open,
    message,
    onClose,
    autoCloseDuration = 500, // default 0.5 seconds
}) => {
    useEffect(() => {
        if (open) {
            const timer = setTimeout(() => {
                onClose();
            }, autoCloseDuration);

            return () => clearTimeout(timer);
        }
    }, [open, onClose, autoCloseDuration]);

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="sm"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: '12px',
                    backgroundColor: 'white',
                    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.15)',
                    py: 4,
                    px: 3,
                },
            }}
            BackdropProps={{
                sx: {
                    backdropFilter: 'blur(8px)',
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                },
            }}
        >
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 2,
                }}
            >
                {/* Success Icon */}
                <CheckCircleIcon
                    sx={{
                        fontSize: '4rem',
                        color: '#10B981', // Green color
                    }}
                />

                {/* Success Message */}
                <Typography
                    sx={{
                        fontSize: '1.25rem',
                        fontWeight: 600,
                        color: '#111827',
                        textAlign: 'center',
                    }}
                >
                    {message}
                </Typography>
            </Box>
        </Dialog>
    );
};

export default SuccessModal;
