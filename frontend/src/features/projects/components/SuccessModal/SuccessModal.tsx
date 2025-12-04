/**
 * Success Modal Component
 * Displays success message after completing an action
 */
import React, { useEffect } from 'react';
import { Typography, Box } from '@mui/material';
import { Dialog } from '@components/wrappers';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

/**
 * Props for SuccessModal component
 */
interface SuccessModalProps {
  /**
   * Whether the modal is open
   */
  open: boolean;
  /**
   * Title of the success message
   */
  title?: string;
  /**
   * Success message to display
   */
  message: string;
  /**
   * Handler for closing the modal
   */
  onClose: () => void;
}

/**
 * Success Modal Component
 * Shows a success message with a check icon
 * Auto-closes after 1 second
 * @param props - Component props
 * @returns JSX Element
 */
export const SuccessModal: React.FC<SuccessModalProps> = ({
  open,
  title = 'Success',
  message,
  onClose,
}) => {
  // Auto-close after 1 second
  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        onClose();
      }, 1000);

      return () => clearTimeout(timer);
    }
  }, [open, onClose]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title=""
      showActions={false}
      maxWidth="sm"
      PaperProps={{
        sx: {
          borderRadius: '16px',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)',
        },
      }}
      sx={{
        '& .MuiDialog-container': {
          backdropFilter: 'blur(4px)',
        },
        '& .MuiDialogActions-root': {
          px: 3,
          pb: 3,
          pt: 2,
          justifyContent: 'center',
        },
        '& .MuiButton-root': {
          borderRadius: '8px',
          textTransform: 'none',
          fontWeight: 600,
          fontSize: '0.9rem',
          px: 4,
          py: 1,
          minWidth: 120,
        },
        '& .MuiButton-contained': {
          bgcolor: '#10B981',
          '&:hover': {
            bgcolor: '#059669',
          },
        },
      }}
    >
      <Box sx={{ px: 3, pt: 3, pb: 2 }}>
        {/* Success Icon */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'center',
            mb: 2,
          }}
        >
          <Box
            sx={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              bgcolor: '#D1FAE5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CheckCircleIcon sx={{ fontSize: 36, color: '#10B981' }} />
          </Box>
        </Box>

        {/* Title */}
        <Typography
          variant="h6"
          sx={{
            fontWeight: 700,
            fontSize: '1.25rem',
            color: '#111827',
            textAlign: 'center',
            mb: 2,
          }}
        >
          {title}
        </Typography>

        {/* Message */}
        <Typography
          variant="body1"
          sx={{
            color: '#6B7280',
            textAlign: 'center',
            lineHeight: 1.6,
          }}
        >
          {message}
        </Typography>
      </Box>
    </Dialog>
  );
};

export default SuccessModal;
