/**
 * User Search Autocomplete Component
 * Handles user search with API integration, debouncing, and delete functionality
 */
import React, { useMemo } from 'react';
import { Autocomplete } from '@components/wrappers';
import { useSearchUsers } from '@features/users/hooks/useUsers';
import { SearchUser } from '@features/users/services/user.service';
import { useDebounce } from '@hooks/useDebounce';

/**
 * Props for UserSearchAutocomplete component
 */
export interface UserSearchAutocompleteProps {
  /**
   * Index of the user in the array (for tracking)
   */
  index: number;
  /**
   * Current email value
   */
  value: string;
  /**
   * Current search query
   */
  searchQuery: string;
  /**
   * Handler for search query change
   */
  onSearchChange: (query: string) => void;
  /**
   * Handler for value change (email and optional userId)
   */
  onChange: (email: string, userId?: string) => void;
  /**
   * Handler for blur event
   */
  onBlur: (e: React.FocusEvent<any>) => void;
  /**
   * Whether the field has an error
   */
  error?: boolean;
  /**
   * Helper text to display
   */
  helperText?: string;
  /**
   * Whether the field is disabled
   */
  disabled?: boolean;
}

/**
 * User Search Autocomplete Component
 * Provides autocomplete search with debouncing and user selection
 */
export const UserSearchAutocomplete: React.FC<UserSearchAutocompleteProps> = ({
  value,
  searchQuery,
  onSearchChange,
  onChange,
  onBlur,
  error,
  helperText,
  disabled = false,
}) => {
  // Use the search query for API calls, but fallback to value if searchQuery is empty
  const activeSearchQuery = searchQuery || (value && value.length > 0 ? value : '');
  
  // Debounce the search query to avoid too many API calls (300ms delay)
  const debouncedSearchQuery = useDebounce(activeSearchQuery, 300);
  
  // Only search if debounced query has at least 2 characters
  const { data: users = [], isLoading } = useSearchUsers(
    debouncedSearchQuery,
    debouncedSearchQuery.length >= 2
  );

  // Transform users to autocomplete options
  const options = useMemo(() => {
    return users.map((user: SearchUser) => ({
      label: user.email,
      value: user.email,
      email: user.email,
      userId: user.id,
      name: user.name || user.first_name || user.last_name || '',
    }));
  }, [users]);

  // Find the selected option or create one from the current value
  const selectedOption = useMemo(() => {
    if (!value) return null;
    const found = options.find((opt) => opt.value === value);
    if (found) return found;
    // If value exists but not in options, create a temporary option
    return { label: value, value: value };
  }, [options, value]);

  return (
    <Autocomplete
      freeSolo
      options={options}
      value={selectedOption}
      inputValue={searchQuery}
      onInputChange={(_event, newInputValue) => {
        onSearchChange(newInputValue);
      }}
      onChange={(_event, newValue) => {
        if (typeof newValue === 'string') {
          onChange(newValue);
        } else if (newValue && 'value' in newValue) {
          const option = newValue as { value: string; userId?: string };
          onChange(option.value, option.userId);
        } else {
          onChange('', undefined);
        }
      }}
      onBlur={onBlur}
      loading={isLoading}
      getOptionLabel={(option) => {
        if (typeof option === 'string') {
          return option;
        }
        return option.label || '';
      }}
      isOptionEqualToValue={(option, value) => {
        if (typeof option === 'string' || typeof value === 'string') {
          return option === value;
        }
        return option.value === value.value;
      }}
      label="Search"
      placeholder="Search"
      error={error}
      helperText={helperText}
      disabled={disabled}
      fullWidth
    />
  );
};

export default UserSearchAutocomplete;

