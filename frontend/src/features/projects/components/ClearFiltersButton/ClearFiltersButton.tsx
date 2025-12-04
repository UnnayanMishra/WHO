/**
 * ClearFiltersButton Component
 * 
 * A button to clear all active filters and reset to default state.
 * Uses wrapper components for consistency.
 * 
 * Features:
 * - Clears search text, status, and category filters
 * - Only visible when filters are active
 * - Clean Material UI design
 * 
 * @summary Button component for clearing all filters
 */
import React from 'react';
import { Button } from '@components/wrappers';
import { Clear as ClearIcon } from '@mui/icons-material';

/**
 * Props for ClearFiltersButton component
 */
export interface ClearFiltersButtonProps {
  /**
   * Whether filters are active
   */
  hasActiveFilters: boolean;
  /**
   * Handler for clearing filters
   */
  onClick: () => void;
  /**
   * Additional CSS classes or styles
   */
  sx?: any;
}

/**
 * ClearFiltersButton Component
 * Provides a button to clear all active filters
 * 
 * @param props - Component props
 * @returns JSX Element
 */
export const ClearFiltersButton: React.FC<ClearFiltersButtonProps> = ({
  hasActiveFilters,
  onClick,
  sx,
}) => {
  if (!hasActiveFilters) {
    return null;
  }

  return (
    <Button
      variant="outlined"
      size="small"
      startIcon={<ClearIcon />}
      onClick={onClick}
      sx={{
        textTransform: 'none',
        ...sx,
      }}
    >
      Clear Filters
    </Button>
  );
};

export default ClearFiltersButton;

