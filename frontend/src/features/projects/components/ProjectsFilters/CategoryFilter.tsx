/**
 * Category Filter Component
 * Provides dropdown filter for RFP category
 * Uses wrapper components for consistency
 */
import React from 'react';
import { Select } from '@components/wrappers';
import { Category } from '../../services/project.service';

/**
 * Props for CategoryFilter component
 */
interface CategoryFilterProps {
  /**
   * Current selected category ID
   */
  value: string | 'All';
  /**
   * Handler for category change
   */
  onChange: (value: string | 'All') => void;
  /**
   * Array of available categories
   */
  categories: Category[];
  /**
   * Whether categories are loading
   */
  loading?: boolean;
}

/**
 * Category Filter Component
 * Displays a select dropdown for filtering by RFP category
 * @param props - Component props
 * @returns JSX Element
 */
export const CategoryFilter: React.FC<CategoryFilterProps> = ({
  value,
  onChange,
  categories,
  loading = false,
}) => {
  /**
   * Build category options from categories array
   */
  const categoryOptions = React.useMemo(() => {
    const options = [{ value: 'All', label: 'All Categories' }];
    const categoryOptions = categories.map((category) => ({
      value: category.id,
      label: category.name,
    }));
    return [...options, ...categoryOptions];
  }, [categories]);

  return (
    <Select
      value={value}
      onChange={(e) => onChange(e.target.value as string | 'All')}
      options={categoryOptions}
      label="Category"
      size="small"
      sx={{
        minWidth: 180,
        '& .MuiOutlinedInput-root': {
          color: 'white',
          backgroundColor: 'rgba(255, 255, 255, 0.05)',
          '& fieldset': {
            borderColor: 'rgba(255, 255, 255, 0.5) !important',
          },
          '&:hover fieldset': {
            borderColor: 'rgba(255, 255, 255, 0.7) !important',
          },
          '&.Mui-focused fieldset': {
            borderColor: '#6366f1 !important',
          },
        },
        '& .MuiInputLabel-root': {
          color: 'rgba(255, 255, 255, 0.7)',
          '&.Mui-focused': {
            color: '#6366f1',
          },
        },
        '& .MuiSvgIcon-root': {
          color: 'rgba(255, 255, 255, 0.7)',
        },
      }}
      fullWidth={false}
      disabled={loading}
    />
  );
};

export default CategoryFilter;


