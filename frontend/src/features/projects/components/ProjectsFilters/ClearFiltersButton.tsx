/**
 * Clear Filters Button Component
 * Provides a button to reset all filters
 * Uses wrapper components for consistency
 */
import React from 'react';
import { Button } from '@components/wrappers';
import { Clear as ClearIcon } from '@mui/icons-material';

/**
 * Props for ClearFiltersButton component
 */
interface ClearFiltersButtonProps {
  /**
   * Handler for clear filters action
   */
  onClick: () => void;
  /**
   * Whether filters are active (button disabled if false)
   */
  hasActiveFilters: boolean;
}

/**
 * Clear Filters Button Component
 * Displays a button to clear all active filters
 * @param props - Component props
 * @returns JSX Element
 */
export const ClearFiltersButton: React.FC<ClearFiltersButtonProps> = ({
  onClick,
  hasActiveFilters,
}) => {
  if (!hasActiveFilters) {
    return null;
  }

  return (
    <Button
      variant="outlined"
      startIcon={<ClearIcon />}
      onClick={onClick}
      size="small"
      sx={{
        textTransform: 'none',
        borderColor: 'text.secondary',
        color: 'text.secondary',
        '&:hover': {
          borderColor: 'text.primary',
          color: 'text.primary',
          backgroundColor: 'action.hover',
        },
      }}
    >
      Clear Filters
    </Button>
  );
};

export default ClearFiltersButton;


