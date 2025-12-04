/**
 * Custom Error Modal Component
 * Displays authentication errors with a theme matching the login page
 */
import React from 'react';
import { Box, Typography, Modal, IconButton, Fade, Backdrop } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import { Button } from '@components/wrappers';

interface ErrorModalProps {
  /**
   * Whether the modal is open
   */
  open: boolean;
  /**
   * Error message to display
   */
  message: string;
  /**
   * Handler for closing the modal
   */
  onClose: () => void;
  /**
   * Optional title for the error (defaults to "Authentication Failed")
   */
  title?: string;
}

/**
 * ErrorModal Component
 * Beautiful animated modal for displaying errors with login page theme
 */
export const ErrorModal: React.FC<ErrorModalProps> = ({
  open,
  message,
  onClose,
  title = 'Authentication Failed',
}) => {
  return (
    <Modal
      open={open}
      onClose={onClose}
      closeAfterTransition
      slots={{ backdrop: Backdrop }}
      slotProps={{
        backdrop: {
          timeout: 500,
          sx: {
            backdropFilter: 'blur(8px)',
            background: 'rgba(15, 23, 42, 0.75)',
          },
        },
      }}
    >
      <Fade in={open}>
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: { xs: '90%', sm: '480px' },
            maxWidth: '95vw',
            outline: 'none',
          }}
        >
          {/* Main Error Card */}
          <Box
            sx={{
              background: 'rgba(30, 41, 59, 0.95)',
              backdropFilter: 'blur(20px)',
              borderRadius: '24px',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              boxShadow: '0 20px 60px rgba(239, 68, 68, 0.3), 0 0 40px rgba(239, 68, 68, 0.2)',
              position: 'relative',
              overflow: 'hidden',
              animation: 'modalSlideIn 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
              '@keyframes modalSlideIn': {
                '0%': {
                  opacity: 0,
                  transform: 'scale(0.9) translateY(20px)',
                },
                '100%': {
                  opacity: 1,
                  transform: 'scale(1) translateY(0)',
                },
              },
            }}
          >
            {/* Animated gradient top border */}
            <Box
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '4px',
                background: 'linear-gradient(90deg, #ef4444 0%, #dc2626 50%, #ef4444 100%)',
                backgroundSize: '200% 100%',
                animation: 'shimmer 3s ease-in-out infinite',
                '@keyframes shimmer': {
                  '0%, 100%': { backgroundPosition: '0% 0%' },
                  '50%': { backgroundPosition: '100% 0%' },
                },
              }}
            />

            {/* Close button */}
            <IconButton
              onClick={onClose}
              sx={{
                position: 'absolute',
                top: 16,
                right: 16,
                color: 'rgba(255, 255, 255, 0.7)',
                bgcolor: 'rgba(255, 255, 255, 0.05)',
                width: 36,
                height: 36,
                transition: 'all 0.2s ease',
                '&:hover': {
                  bgcolor: 'rgba(239, 68, 68, 0.15)',
                  color: '#ef4444',
                  transform: 'rotate(90deg)',
                },
              }}
            >
              <CloseIcon sx={{ fontSize: 20 }} />
            </IconButton>

            {/* Content */}
            <Box sx={{ p: { xs: 3, sm: 4 }, pt: { xs: 4, sm: 5 } }}>
              {/* Error Icon with Glow */}
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'center',
                  mb: 3,
                }}
              >
                <Box
                  sx={{
                    position: 'relative',
                    display: 'inline-flex',
                  }}
                >
                  {/* Pulsing glow effect */}
                  <Box
                    sx={{
                      position: 'absolute',
                      top: '50%',
                      left: '50%',
                      transform: 'translate(-50%, -50%)',
                      width: 100,
                      height: 100,
                      borderRadius: '50%',
                      background: 'radial-gradient(circle, rgba(239, 68, 68, 0.4) 0%, transparent 70%)',
                      animation: 'pulse 2s ease-in-out infinite',
                      '@keyframes pulse': {
                        '0%, 100%': {
                          opacity: 0.6,
                          transform: 'translate(-50%, -50%) scale(1)',
                        },
                        '50%': {
                          opacity: 1,
                          transform: 'translate(-50%, -50%) scale(1.2)',
                        },
                      },
                    }}
                  />

                  {/* Icon container */}
                  <Box
                    sx={{
                      position: 'relative',
                      width: 72,
                      height: 72,
                      borderRadius: '50%',
                      background: 'rgba(239, 68, 68, 0.15)',
                      border: '2px solid rgba(239, 68, 68, 0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      animation: 'iconBounce 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                      '@keyframes iconBounce': {
                        '0%': { transform: 'scale(0)' },
                        '50%': { transform: 'scale(1.1)' },
                        '100%': { transform: 'scale(1)' },
                      },
                    }}
                  >
                    <ErrorOutlineIcon
                      sx={{
                        fontSize: 40,
                        color: '#ef4444',
                        filter: 'drop-shadow(0 0 8px rgba(239, 68, 68, 0.5))',
                      }}
                    />
                  </Box>
                </Box>
              </Box>

              {/* Title */}
              <Typography
                sx={{
                  color: 'white',
                  fontSize: { xs: '1.5rem', sm: '1.75rem' },
                  fontWeight: 700,
                  textAlign: 'center',
                  mb: 2,
                  letterSpacing: '-0.02em',
                }}
              >
                {title}
              </Typography>

              {/* Message */}
              <Typography
                sx={{
                  color: 'rgba(255, 255, 255, 0.8)',
                  fontSize: { xs: '0.95rem', sm: '1rem' },
                  textAlign: 'center',
                  lineHeight: 1.6,
                  mb: 4,
                  px: { xs: 1, sm: 2 },
                }}
              >
                {message}
              </Typography>

              {/* Action Button */}
              <Button
                variant="contained"
                fullWidth
                onClick={onClose}
                sx={{
                  bgcolor: '#ef4444',
                  color: 'white',
                  py: 1.5,
                  fontSize: '1rem',
                  fontWeight: 600,
                  borderRadius: '12px',
                  textTransform: 'none',
                  boxShadow: '0 4px 12px rgba(239, 68, 68, 0.4)',
                  transition: 'all 0.3s ease',
                  position: 'relative',
                  overflow: 'hidden',
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    top: 0,
                    left: '-100%',
                    width: '100%',
                    height: '100%',
                    background: 'linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.2), transparent)',
                    animation: 'buttonShine 3s ease-in-out infinite',
                  },
                  '@keyframes buttonShine': {
                    '0%': { left: '-100%' },
                    '50%': { left: '100%' },
                    '100%': { left: '100%' },
                  },
                  '&:hover': {
                    bgcolor: '#dc2626',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 6px 20px rgba(239, 68, 68, 0.5)',
                  },
                  '&:active': {
                    transform: 'scale(0.98)',
                  },
                }}
              >
                Try Again
              </Button>

              {/* Helpful tip */}
              <Box
                sx={{
                  mt: 3,
                  pt: 3,
                  borderTop: '1px solid rgba(255, 255, 255, 0.1)',
                }}
              >
                <Typography
                  sx={{
                    color: 'rgba(255, 255, 255, 0.5)',
                    fontSize: '0.8125rem',
                    textAlign: 'center',
                    lineHeight: 1.5,
                  }}
                >
                  Please check your credentials and network connection. If the problem persists, contact support.
                </Typography>
              </Box>
            </Box>
          </Box>
        </Box>
      </Fade>
    </Modal>
  );
};

export default ErrorModal;
