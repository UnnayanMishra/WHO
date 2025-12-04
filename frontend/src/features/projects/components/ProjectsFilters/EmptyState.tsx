/**
 * Empty State Component
 * Displays message when no projects match the applied filters
 * Uses wrapper components for consistency
 */
import React from 'react';
import { Box, Typography } from '@mui/material';
import { SearchOff as SearchOffIcon } from '@mui/icons-material';

/**
 * Props for EmptyState component
 */
interface EmptyStateProps {
  /**
   * Whether filters are active
   */
  hasActiveFilters: boolean;
  /**
   * Custom message (optional)
   */
  message?: string;
}

/**
 * Empty State Component
 * Displays a message when no projects are found
 * @param props - Component props
 * @returns JSX Element
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  hasActiveFilters,
  message,
}) => {
  const displayMessage = message || (
    hasActiveFilters
      ? 'No projects found for the applied filters.'
      : 'No projects found. Create your first project to get started.'
  );

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        py: 8,
        px: 2,
        textAlign: 'center',
      }}
    >
      <SearchOffIcon
        sx={{
          fontSize: 64,
          color: 'text.secondary',
          mb: 2,
          opacity: 0.5,
        }}
      />
      <Typography variant="h6" color="text.secondary" gutterBottom>
        {displayMessage}
      </Typography>
      {hasActiveFilters && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Try adjusting your search or filter criteria.
        </Typography>
      )}
    </Box>
  );
};

export default EmptyState;


