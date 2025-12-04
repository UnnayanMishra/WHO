/**
 * Delete Confirmation Modal Component
 * Displays confirmation dialog before deleting a project
 */
import React from 'react';
import { Typography, Box } from '@mui/material';
import { Dialog } from '@components/wrappers';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

/**
 * Props for DeleteConfirmationModal component
 */
interface DeleteConfirmationModalProps {
  /**
   * Whether the modal is open
   */
  open: boolean;
  /**
   * Project name to display in the confirmation message
   */
  projectName: string;
  /**
   * Handler for closing the modal
   */
  onClose: () => void;
  /**
   * Handler for confirming deletion
   */
  onConfirm: () => void;
  /**
   * Whether the delete operation is in progress
   */
  loading?: boolean;
}

/**
 * Delete Confirmation Modal Component
 * Shows a confirmation dialog before deleting a project
 * @param props - Component props
 * @returns JSX Element
 */
export const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({
  open,
  projectName,
  onClose,
  onConfirm,
  loading = false,
}) => {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      onConfirm={onConfirm}
      title=""
      confirmText="Delete Project"
      cancelText="Cancel"
      loading={loading}
      maxWidth="sm"
      showActions={true}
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
          gap: 2,
        },
        '& .MuiButton-root': {
          borderRadius: '8px',
          textTransform: 'none',
          fontWeight: 600,
          fontSize: '0.9rem',
          px: 3,
          py: 1,
        },
        '& .MuiButton-contained': {
          bgcolor: '#EF4444',
          '&:hover': {
            bgcolor: '#DC2626',
          },
        },
        '& .MuiButton-outlined': {
          borderColor: '#D1D5DB',
          color: '#6B7280',
          '&:hover': {
            borderColor: '#9CA3AF',
            bgcolor: '#F9FAFB',
          },
        },
      }}
    >
      <Box sx={{ px: 3, pt: 3, pb: 2 }}>
        {/* Warning Icon */}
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
              bgcolor: '#FEE2E2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <WarningAmberIcon sx={{ fontSize: 36, color: '#EF4444' }} />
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
          Delete Project
        </Typography>

        {/* Message */}
        <Typography
          variant="body1"
          sx={{
            color: '#6B7280',
            textAlign: 'center',
            lineHeight: 1.6,
            mb: 2,
          }}
        >
          Deleting this project will remove all associated data. This action cannot be undone.
        </Typography>

        {/* Project Name */}
        {projectName && (
          <Box
            sx={{
              bgcolor: '#F9FAFB',
              borderRadius: '8px',
              p: 2,
              border: '1px solid #E5E7EB',
            }}
          >
            <Typography
              variant="body2"
              sx={{
                color: '#6B7280',
                fontSize: '0.875rem',
                mb: 0.5,
              }}
            >
              Project Name:
            </Typography>
            <Typography
              variant="body1"
              sx={{
                color: '#111827',
                fontWeight: 600,
                fontSize: '0.95rem',
              }}
            >
              {projectName}
            </Typography>
          </Box>
        )}
      </Box>
    </Dialog>
  );
};

export default DeleteConfirmationModal;

