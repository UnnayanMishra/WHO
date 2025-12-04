/**
 * Status Chip Component
 * Displays project status with custom styling
 * Uses wrapper components for consistency
 */
import React from 'react';
import { Chip } from '@components/wrappers';
import { ProjectStatus } from '../../types/project.types';
import { formatProjectStatus } from '@utils/helpers';
import CheckIcon from '@mui/icons-material/Check';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';

/**
 * Props for StatusChip component
 */
interface StatusChipProps {
  /**
   * Project status (can be enum or string)
   */
  status: ProjectStatus | string;
}

/**
 * Gets the status styling configuration
 * Returns filled chip with bold colors and icons
 * @param status - Project status (can be enum or string)
 * @returns Styling configuration object
 */
const getStatusStyles = (status: ProjectStatus | string) => {
  const statusStr = String(status).toLowerCase();

  // In Progress - Orange/Amber (lighter with gradient)
  if (statusStr === 'in_progress' || statusStr === 'in progress' || status === ProjectStatus.IN_PROGRESS) {
    return {
      background: 'linear-gradient(135deg, #FBBF24 0%, #F59E0B 100%)',
      color: '#FFFFFF',
      fontWeight: 600,
      boxShadow: 'inset 0 -2px 4px rgba(0, 0, 0, 0.1)',
    };
  }

  // Completed - Green (lighter with gradient)
  if (statusStr === 'completed' || status === ProjectStatus.COMPLETED) {
    return {
      background: 'linear-gradient(135deg, #34D399 0%, #10B981 100%)',
      color: '#FFFFFF',
      fontWeight: 600,
      boxShadow: 'inset 0 -2px 4px rgba(0, 0, 0, 0.1)',
    };
  }

  // New/Pending - Blue (lighter with gradient)
  if (statusStr === 'new' || status === ProjectStatus.NEW || statusStr === 'pending') {
    return {
      background: 'linear-gradient(135deg, #60A5FA 0%, #3B82F6 100%)',
      color: '#FFFFFF',
      fontWeight: 600,
      boxShadow: 'inset 0 -2px 4px rgba(0, 0, 0, 0.1)',
    };
  }

  // Default - Gray
  return {
    backgroundColor: '#6B7280',
    color: '#FFFFFF',
    fontWeight: 600,
  };
};

/**
 * Gets the status icon based on status type
 * @param status - Project status
 * @returns Icon component
 */
const getStatusIcon = (status: ProjectStatus | string) => {
  const statusStr = String(status).toLowerCase();

  // Completed - Check mark (✓)
  if (statusStr === 'completed' || status === ProjectStatus.COMPLETED) {
    return <CheckIcon sx={{ fontSize: '0.95rem' }} />;
  }

  // In Progress - Hourglass (⏳)
  if (statusStr === 'in_progress' || statusStr === 'in progress' || status === ProjectStatus.IN_PROGRESS) {
    return <HourglassEmptyIcon sx={{ fontSize: '0.95rem' }} />;
  }

  // New/Pending - Sparkles (✨)
  if (statusStr === 'new' || status === ProjectStatus.NEW || statusStr === 'pending') {
    return <AutoAwesomeIcon sx={{ fontSize: '0.95rem' }} />;
  }

  // Default - Sparkles
  return <AutoAwesomeIcon sx={{ fontSize: '0.95rem' }} />;
};

/**
 * Status Chip Component
 * Displays project status with custom filled styling
 * @param props - Component props
 * @returns JSX Element
 */
export const StatusChip: React.FC<StatusChipProps> = ({ status }) => {
  const styles = getStatusStyles(status);
  const label = formatProjectStatus(status);
  const icon = getStatusIcon(status);

  return (
    <Chip
      label={label}
      size="small"
      variant="filled"
      icon={icon}
      sx={{
        ...styles,
        border: 'none',
        fontSize: '0.8rem',
        height: '26px',
        borderRadius: '16px',
        '& .MuiChip-label': {
          padding: '0 12px 0 6px',
          fontWeight: 600,
        },
        '& .MuiChip-icon': {
          marginLeft: '10px',
          marginRight: '0px',
          color: 'inherit',
        },
      }}
    />
  );
};

export default StatusChip;


