/**
 * StatusChip Component
 * Reusable MUI Chip component for displaying status (Passed/Failed)
 * Matches the visual style with light backgrounds, dark text, and outlined borders
 */
import React from 'react';
import { Chip as MuiChip, ChipProps as MuiChipProps } from '@mui/material';

export type StatusType = 'passed' | 'failed';

export interface StatusChipProps extends Omit<MuiChipProps, 'color' | 'variant'> {
  /**
   * Status type: 'passed' or 'failed'
   */
  status: StatusType;
  /**
   * Optional label override (defaults to 'Passed' or 'Failed' based on status)
   */
  label?: string;
}

/**
 * StatusChip component
 * Displays a status chip with custom styling:
 * - FAILED: Light red background (#FDECEC), dark red text (#C62828), red border (#E57373)
 * - PASSED: Light green background (#E9F7EF), dark green text (#2E7D32), green border (#81C784)
 */
export const StatusChip: React.FC<StatusChipProps> = ({ 
  status, 
  label,
  size = 'small',
  sx,
  ...rest 
}) => {
  const isPassed = status === 'passed';
  
  // Default label based on status
  const chipLabel = label || (isPassed ? 'Passed' : 'Failed');

  // Styling based on status
  const statusStyles = isPassed
    ? {
        // PASSED: Light green background, dark green text, green border
        bgcolor: '#E9F7EF', // Light green background
        color: '#2E7D32', // Dark green text (green[700])
        border: '1px solid #81C784', // Green border (green[300])
        borderRadius: '6px',
        fontWeight: 500,
        fontSize: '0.75rem',
        height: '24px',
        '& .MuiChip-label': {
          px: 1.5,
        },
      }
    : {
        // FAILED: Light red background, dark red text, red border
        bgcolor: '#FDECEC', // Light red background
        color: '#C62828', // Dark red text (red[700])
        border: '1px solid #E57373', // Red border (red[300])
        borderRadius: '6px',
        fontWeight: 500,
        fontSize: '0.75rem',
        height: '24px',
        '& .MuiChip-label': {
          px: 1.5,
        },
      };

  return (
    <MuiChip
      label={chipLabel}
      size={size}
      sx={{
        ...statusStyles,
        ...sx,
      }}
      {...rest}
    />
  );
};

export default StatusChip;

