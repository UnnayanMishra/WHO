/**
 * Status Filter Component
 * Provides dropdown filter for project status
 * Uses wrapper components for consistency
 */
import React from 'react';
import { Select } from '@components/wrappers';
import { ProjectStatus } from '../../types/project.types';

/**
 * Props for StatusFilter component
 */
interface StatusFilterProps {
  /**
   * Current selected status value
   */
  value: ProjectStatus | 'All';
  /**
   * Handler for status change
   */
  onChange: (value: ProjectStatus | 'All') => void;
}

/**
 * Status filter options
 */
const statusOptions = [
  { value: 'All', label: 'All Statuses' },
  { value: ProjectStatus.NEW, label: 'New' },
  { value: ProjectStatus.IN_PROGRESS, label: 'In Progress' },
  { value: ProjectStatus.COMPLETED, label: 'Completed' },
];

/**
 * Status Filter Component
 * Displays a select dropdown for filtering by project status
 * @param props - Component props
 * @returns JSX Element
 */
export const StatusFilter: React.FC<StatusFilterProps> = ({ value, onChange }) => {
  return (
    <Select
      value={value}
      onChange={(e) => onChange(e.target.value as ProjectStatus | 'All')}
      options={statusOptions}
      label="Status"
      size="small"
      sx={{
        minWidth: 150,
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
    />
  );
};

export default StatusFilter;


