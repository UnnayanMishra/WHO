/**
 * CategoryFilter Component
 *
 * A filter dropdown for filtering projects by RFP category.
 * Uses wrapper components for consistency.
 *
 * Features:
 * - Dropdown selection for RFP category
 * - "All" option to show all categories
 * - Fetches categories from API
 * - Clean Material UI design
 * - Clear X icon when filter is active
 * - Shows selected value as rounded pill chip
 *
 * @summary Category filter dropdown component
 */
import React from 'react';
import { SelectChangeEvent, IconButton, InputAdornment, Chip } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { Select } from '@components/wrappers';
import { useActiveCategories } from '../../hooks/useProjects';

/**
 * Props for CategoryFilter component
 */
export interface CategoryFilterProps {
  /**
   * Current selected category ID value
   */
  value: string | 'All';
  /**
   * Handler for category change
   */
  onChange: (value: string | 'All') => void;
  /**
   * Additional CSS classes or styles
   */
  sx?: any;
}

/**
 * CategoryFilter Component
 * Provides a dropdown filter for RFP category
 * 
 * @param props - Component props
 * @returns JSX Element
 */
export const CategoryFilter: React.FC<CategoryFilterProps> = ({
  value,
  onChange,
  sx,
}) => {
  /**
   * Fetch active categories
   */
  const { data: categories = [], isLoading } = useActiveCategories();

  /**
   * Build category options
   */
  const categoryOptions = [
    { value: 'All', label: 'All Categories' },
    ...categories.map((category) => ({
      value: category.id,
      label: category.name,
    })),
  ];

  /**
   * Handle select change
   */
  const handleChange = (event: SelectChangeEvent<unknown>) => {
    const newValue = event.target.value as string;
    onChange(newValue === 'All' ? 'All' : newValue);
  };

  /**
   * Handle clear filter
   */
  const handleClear = (event: React.MouseEvent | React.SyntheticEvent) => {
    event.stopPropagation();
    event.preventDefault();
    onChange('All');
  };

  /**
   * Check if filter is active
   */
  const isFilterActive = value !== 'All';

  return (
    <Select
      value={value}
      onChange={handleChange}
      options={categoryOptions}
      label="Category"
      variant="outlined"
      size="small"
      fullWidth={false}
      disabled={isLoading}
      renderValue={(selected) => {
        if (!selected || selected === 'All') {
          return <span style={{ color: '#6B7280' }}>All Categories</span>;
        }
        const selectedCategory = categoryOptions.find((opt) => opt.value === selected);
        return (
          <Chip
            label={selectedCategory?.label || selected}
            onDelete={(e) => {
              e.stopPropagation();
              onChange('All');
            }}
            deleteIcon={
              <CloseIcon
                onMouseDown={(e) => {
                  e.stopPropagation();
                }}
              />
            }
            onMouseDown={(e) => {
              e.stopPropagation();
            }}
            sx={{
              bgcolor: '#3B82F6',
              color: 'white',
              borderRadius: '50px',
              fontSize: '0.875rem',
              fontWeight: 500,
              height: '28px',
              '& .MuiChip-deleteIcon': {
                color: 'rgba(255, 255, 255, 0.8)',
                fontSize: '16px',
                '&:hover': {
                  color: 'white',
                },
              },
            }}
          />
        );
      }}
      sx={{
        width: 180,
        '& .MuiOutlinedInput-root': {
          bgcolor: '#E5E7EB',
          borderRadius: '8px',
          fontSize: '0.9rem',
          height: 38,
          '& fieldset': {
            borderColor: '#3B82F6',
            borderWidth: '1.5px',
          },
          '&:hover fieldset': {
            borderColor: '#2563EB',
          },
          '&.Mui-focused fieldset': {
            borderColor: '#3B82F6',
            borderWidth: '2px',
          },
        },
        '& .MuiSelect-select': {
          color: '#374151',
        },
        '& .MuiInputLabel-root': {
          fontSize: '0.9rem',
          fontWeight: 600,
          color: '#3B82F6',
          '&.Mui-focused': {
            color: '#3B82F6',
            fontWeight: 600,
          },
        },
        '& .MuiSvgIcon-root': {
          color: '#3B82F6',
        },
        ...sx,
      }}
    />
  );
};

export default CategoryFilter;

