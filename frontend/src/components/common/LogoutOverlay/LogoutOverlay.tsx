/**
 * Logout Loading Overlay Component
 * Shows a fullscreen black overlay with "Logging out..." message during logout
 */
import React from 'react';
import { Box, CircularProgress, Typography, Fade } from '@mui/material';
import { Logout as LogoutIcon } from '@mui/icons-material';

/**
 * Props for LogoutOverlay component
 */
export interface LogoutOverlayProps {
  /**
   * Whether the overlay is visible
   */
  open: boolean;
}

/**
 * LogoutOverlay Component
 * Displays a fullscreen opaque black overlay with loading indicator during logout
 *
 * @param props - Component props
 * @returns JSX Element
 */
export const LogoutOverlay: React.FC<LogoutOverlayProps> = ({ open }) => {
  return (
    <Fade in={open} timeout={300}>
      <Box
        sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.95)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          gap: 3,
        }}
      >
        {/* Logout Icon */}
        <LogoutIcon
          sx={{
            fontSize: 64,
            color: 'white',
            mb: 2,
          }}
        />

        {/* Loading Spinner */}
        <CircularProgress
          size={60}
          thickness={4}
          sx={{
            color: 'white',
          }}
        />

        {/* Logging Out Text */}
        <Typography
          variant="h5"
          sx={{
            color: 'white',
            fontWeight: 600,
            letterSpacing: '0.5px',
            mt: 2,
          }}
        >
          Logging out...
        </Typography>

        {/* Subtext */}
        <Typography
          variant="body2"
          sx={{
            color: 'rgba(255, 255, 255, 0.7)',
            mt: 1,
          }}
        >
          Please wait while we securely sign you out
        </Typography>
      </Box>
    </Fade>
  );
};

export default LogoutOverlay;
