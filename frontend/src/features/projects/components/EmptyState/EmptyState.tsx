/**
 * EmptyState Component
 * 
 * Displays a message when no projects match the applied filters.
 * Uses wrapper components for consistency.
 * 
 * Features:
 * - Clear messaging for no results
 * - Suggests clearing filters
 * - Clean Material UI design
 * 
 * @summary Empty state component for no search results
 */
import React from 'react';
import { Box, Typography } from '@mui/material';
import { Computer as ComputerIcon } from '@mui/icons-material';

/**
 * Props for EmptyState component
 */
export interface EmptyStateProps {
  /**
   * Message to display (optional)
   */
  message?: string;
  /**
   * Additional CSS classes or styles
   */
  sx?: any;
}

/**
 * EmptyState Component
 * Displays a message when no projects are found
 * 
 * @param props - Component props
 * @returns JSX Element
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  message = 'No projects found for the applied filters.',
  sx,
}) => {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        py: 10,
        px: 2,
        textAlign: 'center',
        background: '#0f172a',
        borderRadius: '20px',
        boxShadow: 'none',
        minHeight: '400px',
        ...sx,
      }}
    >
      <Box
        sx={{
          width: '120px',
          height: '120px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          mb: 3,
          boxShadow: '0 10px 30px rgba(102, 126, 234, 0.3)',
        }}
      >
        <ComputerIcon
          sx={{
            fontSize: 60,
            color: 'white',
          }}
        />
      </Box>
      <Typography
        variant="h5"
        sx={{
          fontWeight: 600,
          color: 'white',
          mb: 1,
        }}
      >
        {message}
      </Typography>
      <Typography
        variant="body1"
        sx={{
          color: 'rgba(255, 255, 255, 0.7)',
          maxWidth: '400px',
        }}
      >
        Try adjusting your search or filters to see more results.
      </Typography>
    </Box>
  );
};

export default EmptyState;

