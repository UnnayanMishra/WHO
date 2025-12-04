/**
 * SearchBar Component
 * 
 * A search input component for filtering projects by name or description.
 * Uses wrapper components for consistency.
 * 
 * Features:
 * - Case-insensitive search
 * - Real-time filtering
 * - Clean Material UI design
 * 
 * @summary Search input component for project filtering
 */
import React from 'react';
import { TextField } from '@components/wrappers';
import { Search as SearchIcon } from '@mui/icons-material';

/**
 * Props for SearchBar component
 */
export interface SearchBarProps {
  /**
   * Current search text value
   */
  value: string;
  /**
   * Handler for search text changes
   */
  onChange: (value: string) => void;
  /**
   * Placeholder text (optional)
   */
  placeholder?: string;
  /**
   * Additional CSS classes or styles
   */
  sx?: any;
}

/**
 * SearchBar Component
 * Provides a search input with icon for filtering projects
 * 
 * @param props - Component props
 * @returns JSX Element
 */
export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Search projects...',
  sx,
}) => {
  /**
   * Handle input change
   */
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onChange(event.target.value);
  };

  return (
    <TextField
      value={value}
      onChange={handleChange}
      placeholder={placeholder}
      variant="outlined"
      size="small"
      startAdornment={<SearchIcon sx={{ color: '#3B82F6', fontSize: '1.1rem' }} />}
      fullWidth={false}
      sx={{
        width: 220,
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
        '& .MuiOutlinedInput-input': {
          color: '#374151',
          '&::placeholder': {
            color: '#6B7280',
            opacity: 1,
          },
        },
        ...sx,
      }}
    />
  );
};

export default SearchBar;

