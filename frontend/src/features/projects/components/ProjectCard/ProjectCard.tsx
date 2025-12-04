/**
 * Project Card Component
 * Displays project information in a card format matching the design
 */
import React, { useState } from 'react';
import { Box, Typography, IconButton, Menu, MenuItem } from '@mui/material';
import { Project, ProjectStatus } from '../../types/project.types';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import DescriptionIcon from '@mui/icons-material/Description';
import CategoryIcon from '@mui/icons-material/Category';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { StatusChip } from '../ProjectTable/StatusChip';
import { useAuthStore } from '@store/auth.store';

/**
 * Props for ProjectCard component
 */
interface ProjectCardProps {
  /**
   * Project data to display
   */
  project: Project;
  /**
   * Click handler for the card
   */
  onClick?: () => void;
  /**
   * Handler for edit action
   */
  onEdit?: () => void;
  /**
   * Handler for delete action
   */
  onDelete?: () => void;
}


/**
 * Project Card Component
 * Displays project tile matching the design from the image
 * @param props - Component props
 * @returns JSX Element
 */
export const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  onClick,
  onEdit,
  onDelete,
}) => {
  const { user } = useAuthStore();
  const isSuperAdmin = user?.roles?.includes('ADMIN') || user?.role?.includes('ADMIN');

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const isMenuOpen = Boolean(anchorEl);

  /**
   * Can edit (not disabled when status is Completed)
   */
  const canEdit =
    String(project.status).toLowerCase() !== 'completed' &&
    project.status !== ProjectStatus.COMPLETED;

  /**
   * Can delete (only when status is New and user is super admin)
   */
  const canDelete =
    isSuperAdmin &&
    (String(project.status).toLowerCase() === 'new' ||
    project.status === ProjectStatus.NEW);

  /**
   * Handles opening the menu
   */
  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    event.stopPropagation();
    setAnchorEl(event.currentTarget);
  };

  /**
   * Handles closing the menu
   */
  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  /**
   * Handles edit action
   */
  const handleEdit = () => {
    handleMenuClose();
    if (onEdit) {
      onEdit();
    }
  };

  /**
   * Handles delete action
   */
  const handleDelete = () => {
    handleMenuClose();
    if (onDelete) {
      onDelete();
    }
  };

  /**
   * Formats date for display (MM/DD/YYYY format)
   */
  const formatDate = (dateString: string): string => {
    try {
      const date = new Date(dateString);
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const year = date.getFullYear();
      return `${month}/${day}/${year}`;
    } catch {
      return dateString;
    }
  };

  return (
    <Box
      sx={{
        bgcolor: '#FAFAFA',
        border: '1px solid #E5E7EB',
        borderRadius: '8px',
        p: { xs: 2, sm: 2.5 },
        height: '100%',
        minHeight: { xs: '240px', sm: '260px', md: '280px' },
        display: 'flex',
        flexDirection: 'column',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'all 0.3s ease',
        '&:hover': {
          boxShadow: '0 8px 30px rgba(59, 130, 246, 0.5)',
          borderColor: '#3B82F6',
          transform: 'translateY(-4px)',
        },
      }}
      onClick={onClick}
    >
      {/* Header with title and three-dot menu */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1, pr: 1 }}>
          <FolderOpenIcon sx={{ fontSize: '1.3rem', color: '#60A5FA' }} />
          <Typography
            sx={{
              fontWeight: 400,
              fontSize: '1.125rem',
              color: '#374151',
              wordWrap: 'break-word',
              overflowWrap: 'break-word',
            }}
          >
            {(project as any).name || project.projectName}
          </Typography>
        </Box>
        <IconButton
          size="small"
          onClick={handleMenuOpen}
          sx={{
            color: '#6B7280',
            p: 0.5,
            '&:hover': {
              bgcolor: '#F3F4F6',
            },
          }}
        >
          <MoreVertIcon fontSize="small" />
        </IconButton>
      </Box>

      {/* Menu with colored icon buttons only */}
      <Menu
        anchorEl={anchorEl}
        open={isMenuOpen}
        onClose={handleMenuClose}
        anchorOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
        PaperProps={{
          sx: {
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            gap: 1,
            p: 1,
          }}
        >
          <IconButton
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              handleEdit();
            }}
            disabled={!canEdit}
            sx={{
              bgcolor: !canEdit ? '#F3F4F6' : '#DBEAFE',
              color: !canEdit ? '#9CA3AF' : '#3B82F6',
              borderRadius: '6px',
              width: 36,
              height: 36,
              '&:hover': {
                bgcolor: !canEdit ? '#F3F4F6' : '#BFDBFE',
              },
              '&.Mui-disabled': {
                bgcolor: '#F3F4F6',
                color: '#9CA3AF',
              },
            }}
          >
            <EditIcon sx={{ fontSize: 18 }} />
          </IconButton>

          {isSuperAdmin && (
            <IconButton
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                handleDelete();
              }}
              disabled={!canDelete}
              sx={{
                bgcolor: !canDelete ? '#F3F4F6' : '#FEE2E2',
                color: !canDelete ? '#9CA3AF' : '#EF4444',
                borderRadius: '6px',
                width: 36,
                height: 36,
                cursor: !canDelete ? 'not-allowed' : 'pointer',
                '&:hover': {
                  bgcolor: !canDelete ? '#F3F4F6' : '#FECACA',
                },
                '&.Mui-disabled': {
                  bgcolor: '#F3F4F6',
                  color: '#9CA3AF',
                },
              }}
            >
              <DeleteIcon sx={{ fontSize: 18 }} />
            </IconButton>
          )}
        </Box>
      </Menu>

      {/* Description */}
      <Box sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1,
        mb: 2,
        flex: 1,
        p: 1.5,
        borderRadius: '6px',
        bgcolor: '#f8f9fa',
        overflow: 'hidden',
      }}>
        <DescriptionIcon sx={{ fontSize: '1rem', color: '#9CA3AF', mt: 0.2, flexShrink: 0 }} />
        <Typography
          sx={{
            fontSize: '0.875rem',
            color: '#374151',
            flex: 1,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: '-webkit-box',
            WebkitLineClamp: 4,
            WebkitBoxOrient: 'vertical',
            lineHeight: 1.6,
            wordBreak: 'break-word',
          }}
        >
          {project.description || 'No description provided'}
        </Typography>
      </Box>

      {/* Footer with RFP Category, Due Date, and Status */}
      <Box>
        {/* Labels Row */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.25 }}>
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <CategoryIcon sx={{ fontSize: '0.9rem', color: '#9CA3AF' }} />
            <Typography
              sx={{
                fontSize: '0.75rem',
                color: '#111827',
                fontWeight: 700,
              }}
            >
              RFP Category
            </Typography>
          </Box>
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
            <CalendarTodayIcon sx={{ fontSize: '0.9rem', color: '#9CA3AF' }} />
            <Typography
              sx={{
                fontSize: '0.75rem',
                color: '#111827',
                fontWeight: 700,
              }}
            >
              Due Date
            </Typography>
          </Box>
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5 }}>
            <CheckCircleOutlineIcon sx={{ fontSize: '0.9rem', color: '#9CA3AF' }} />
            <Typography
              sx={{
                fontSize: '0.75rem',
                color: '#111827',
                fontWeight: 700,
              }}
            >
              Status
            </Typography>
          </Box>
        </Box>

        {/* Values Row */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box sx={{ flex: 1 }}>
            <Typography
              sx={{
                fontSize: '0.875rem',
                color: '#374151',
                fontWeight: 500,
                wordWrap: 'break-word',
                overflowWrap: 'break-word',
              }}
            >
              {(project as any).category?.name || 'Type 1'}
            </Typography>
          </Box>
          <Box sx={{ flex: 1, textAlign: 'center' }}>
            <Typography
              sx={{
                fontSize: '0.875rem',
                color: '#374151',
                fontWeight: 500,
              }}
            >
              {formatDate((project as any).due_date || project.dueDate)}
            </Typography>
          </Box>
          <Box sx={{ flex: 1, display: 'flex', justifyContent: 'flex-end' }}>
            <StatusChip status={project.status} />
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

export default ProjectCard;

