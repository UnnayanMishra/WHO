/**
 * Search Bar Component
 * Provides search input for filtering projects
 * Uses wrapper components for consistency
 */
import React from 'react';
import { TextField } from '@components/wrappers';
import { Search as SearchIcon } from '@mui/icons-material';

/**
 * Props for SearchBar component
 */
interface SearchBarProps {
  /**
   * Current search text value
   */
  value: string;
  /**
   * Handler for search text change
   */
  onChange: (value: string) => void;
  /**
   * Placeholder text
   */
  placeholder?: string;
}

/**
 * Search Bar Component
 * Displays a search input with search icon
 * @param props - Component props
 * @returns JSX Element
 */
export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Search projects...',
}) => {
  return (
    <TextField
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      startAdornment={<SearchIcon />}
      size="small"
      sx={{
        minWidth: 300,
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
        '& .MuiInputBase-input::placeholder': {
          color: 'rgba(255, 255, 255, 0.7)',
          opacity: 1,
        },
        '& .MuiSvgIcon-root': {
          color: 'rgba(255, 255, 255, 0.7)',
        },
      }}
    />
  );
};

export default SearchBar;


