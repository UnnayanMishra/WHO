/**
 * Users filter toolbar
 * Provides search field and role filter dropdown
 */
import React from 'react';
import { Box } from '@mui/material';
import { useTranslation } from 'react-i18next';
import SearchIcon from '@mui/icons-material/Search';
import { TextField, Select } from '@components/wrappers';
import { UserFilters } from '../types/user.types';

interface UserFiltersProps {
  value: UserFilters;
  onChange: (next: UserFilters) => void;
  onClear: () => void;
}

/**
 * Renders filter controls for the users list
 */
export const UserFiltersBar: React.FC<UserFiltersProps> = ({ value, onChange }) => {
  const { t } = useTranslation('common');

  const roleOptions = [
    { value: '', label: t('users.filters.allRoles') },
    { value: 'ADMIN', label: t('users.filters.admin') },
    { value: 'RFP_MANAGER', label: t('users.filters.rfpManager') },
  ];

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        gap: 2,
        alignItems: 'center',
        justifyContent: 'flex-start',
        width: '100%',
      }}
    >
      {/* Search Field */}
      <TextField
        placeholder={t('users.filters.searchPlaceholder')}
        value={value.query ?? ''}
        onChange={(e) => onChange({ ...value, query: e.target.value || undefined })}
        startAdornment={<SearchIcon fontSize="small" />}
        sx={{
          flexGrow: 1,
          minWidth: { xs: '100%', sm: 300 },
          '& .MuiOutlinedInput-root': {
            height: 50,
            px: 2,

            display: 'flex',
            alignItems: 'center',
          },
          '& input': {
            padding: '0 !important',
          },
        }}
      />



      {/* Role Filter Dropdown */}
      <Select
        id="role-filter"
        size="small"
        value={value.role ?? ''}
        label={t('users.filters.filterByRole')}
        displayEmpty
        InputLabelProps={{
          shrink: true,
        }}
        onChange={(e) => {
          const roleValue = e.target.value as 'ADMIN' | 'RFP_MANAGER' | '';
          // Keep empty string for "All Roles", only use undefined when explicitly clearing
          onChange({ ...value, role: roleValue === '' ? '' : roleValue });
        }}
        options={roleOptions}
        renderValue={(selected) => {
          if (selected === '' || selected === undefined) {
            return roleOptions.find(opt => opt.value === '')?.label || '';
          }
          return roleOptions.find(opt => opt.value === selected)?.label || '';
        }}
        sx={{
          minWidth: { xs: '100%', sm: 180 },
          maxWidth: 220,
          '& .MuiFormControl-root': {
            '& .MuiOutlinedInput-root': {
              borderRadius: 2,
              height: 40, 
              px: 2,
              '& .MuiSelect-select': {
                padding: '8.5px 32px 8.5px 14px',
                boxSizing: 'border-box',
              },
            },
            '& .MuiInputLabel-root': {
              fontWeight: 500,
              lineHeight: '1.4375em',
              '&.MuiInputLabel-shrink': {
                transform: 'translate(14px, -9px) scale(0.75)',
              },
            },
          },
        }}
      />






    </Box>
  );
};

export default UserFiltersBar;
