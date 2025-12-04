/**
 * Project Table Component
 * Displays projects in a grid-based list format matching Category Management style
 */
import React from 'react';
import { Box, Typography, CircularProgress, IconButton, Tooltip } from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  UnfoldMore as UnfoldMoreIcon,
} from '@mui/icons-material';
import { Project, ProjectStatus } from '../../types/project.types';
import { StatusChip } from './StatusChip';
import { useAuthStore } from '@store/auth.store';

/**
 * Props for ProjectTable component
 */
interface ProjectTableProps {
  /**
   * Array of projects to display
   */
  projects: Project[];
  /**
   * Whether data is loading
   */
  loading?: boolean;
  /**
   * Error message if any
   */
  error?: Error | null;
  /**
   * Handler for project row click
   */
  onProjectClick?: (project: Project) => void;
  /**
   * Handler for project edit
   */
  onEdit?: (project: Project) => void;
  /**
   * Handler for project delete
   */
  onDelete?: (project: Project) => void;
  /**
   * Pagination configuration (optional)
   */
  pagination?: {
    page: number;
    pageSize: number;
    totalCount: number;
    onPageChange: (event: unknown, newPage: number) => void;
    onPageSizeChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  };
}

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

/**
 * Truncates text to a maximum length
 */
const truncateText = (text: string | undefined, maxLength: number = 50): string => {
  if (!text) return '-';
  if (text.length <= maxLength) return text;
  return `${text.substring(0, maxLength)}...`;
};

/**
 * Project Table Component
 */
export const ProjectTable: React.FC<ProjectTableProps> = ({
  projects,
  loading = false,
  error = null,
  onProjectClick,
  onEdit,
  onDelete,
  pagination,
}) => {
  const { user } = useAuthStore();
  const isSuperAdmin = user?.roles?.includes('ADMIN') || user?.role?.includes('ADMIN');

  const [sortOrder, setSortOrder] = React.useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = React.useState(1);
  const itemsPerPage = 10;

  const handleSort = () => {
    setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    setCurrentPage(1);
  };

  // Use server-side pagination if available, otherwise use client-side
  const displayProjects = pagination
    ? projects
    : React.useMemo(() => {
        const sorted = [...projects].sort((a, b) => {
          const dateA = new Date((a as any).created_at || a.createdAt).getTime();
          const dateB = new Date((b as any).created_at || b.createdAt).getTime();
          return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
        });

        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        return sorted.slice(startIndex, endIndex);
      }, [projects, sortOrder, currentPage]);

  const totalCount = pagination ? pagination.totalCount : projects.length;
  const totalPages = Math.ceil(totalCount / itemsPerPage);
  const startIndex = pagination ? pagination.page * pagination.pageSize : (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + (pagination?.pageSize || itemsPerPage), totalCount);

  const handlePreviousPage = () => {
    if (pagination) {
      if (pagination.page > 0) {
        pagination.onPageChange(null, pagination.page - 1);
      }
    } else {
      if (currentPage > 1) {
        setCurrentPage(currentPage - 1);
      }
    }
  };

  const handleNextPage = () => {
    if (pagination) {
      if (pagination.page < totalPages - 1) {
        pagination.onPageChange(null, pagination.page + 1);
      }
    } else {
      if (currentPage < totalPages) {
        setCurrentPage(currentPage + 1);
      }
    }
  };

  const currentPageNum = pagination ? pagination.page + 1 : currentPage;

  // Loading state
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  // Error state
  if (error) {
    return (
      <Box sx={{ textAlign: 'center', py: 8 }}>
        <Typography sx={{ color: '#EF4444' }}>
          {error.message || 'Failed to load projects'}
        </Typography>
      </Box>
    );
  }

  // Empty state
  if (displayProjects.length === 0 && !loading) {
    return (
      <Box sx={{ textAlign: 'center', py: 8 }}>
        <Typography variant="h6" color="text.secondary" gutterBottom>
          No projects found
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Create your first project to get started
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ minWidth: '900px' }}>
      {/* Container with border */}
      <Box
        sx={{
          border: '1px solid #000000',
          borderRadius: '12px',
          bgcolor: 'white',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          height: '750px',
        }}
      >
        {/* Table Header */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: '2fr 1.5fr 1fr 1.2fr 1fr 120px',
            gap: 2,
            px: 3,
            py: 2,
            borderBottom: '1px solid #E5E7EB',
            bgcolor: '#F3F4F6',
            flexShrink: 0,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              cursor: 'pointer',
              userSelect: 'none',
            }}
            onClick={handleSort}
          >
            <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
              Project Name
            </Typography>
            <UnfoldMoreIcon sx={{ fontSize: '1.2rem', color: '#9CA3AF', ml: 0.5 }} />
          </Box>
          <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
            Description
          </Typography>
          <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
            Due Date
          </Typography>
          <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
            RFP Category
          </Typography>
          <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
            Status
          </Typography>
          <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
            Actions
          </Typography>
        </Box>

        {/* Project List - Scrollable */}
        <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
          <Box>
            {displayProjects.map((project) => {
              const canEdit =
                String(project.status).toLowerCase() !== 'completed' &&
                project.status !== ProjectStatus.COMPLETED;
              const canDelete =
                isSuperAdmin &&
                (String(project.status).toLowerCase() === 'new' ||
                project.status === ProjectStatus.NEW);

              return (
                <Box
                  key={project.id}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: '2fr 1.5fr 1fr 1.2fr 1fr 120px',
                    gap: 2,
                    alignItems: 'center',
                    px: 3,
                    py: 2.5,
                    borderBottom: '1px solid #E5E7EB',
                    transition: 'all 0.2s',
                    cursor: onProjectClick ? 'pointer' : 'default',
                    '&:hover': {
                      bgcolor: '#F3F4F6',
                      boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                    },
                  }}
                  onClick={onProjectClick ? () => onProjectClick(project) : undefined}
                >
                  {/* Project Name */}
                  <Typography sx={{ fontSize: '0.95rem', fontWeight: 500, color: '#111827' }}>
                    {(project as any).name || project.projectName}
                  </Typography>

                  {/* Description */}
                  <Typography sx={{ fontSize: '0.9rem', color: '#6B7280' }}>
                    {truncateText(project.description, 40)}
                  </Typography>

                  {/* Due Date */}
                  <Typography sx={{ fontSize: '0.9rem', color: '#374151', fontWeight: 500 }}>
                    {formatDate((project as any).due_date || project.dueDate)}
                  </Typography>

                  {/* RFP Category */}
                  <Typography sx={{ fontSize: '0.9rem', color: '#374151' }}>
                    {(project as any).category?.name || '-'}
                  </Typography>

                  {/* Status */}
                  <Box>
                    <StatusChip status={project.status} />
                  </Box>

                  {/* Actions */}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Tooltip
                      title={!canEdit ? 'Cannot edit completed projects' : ''}
                      placement="top"
                      arrow
                    >
                      <span>
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onEdit && canEdit) {
                              onEdit(project);
                            }
                          }}
                          disabled={!canEdit}
                          sx={{
                            bgcolor: !canEdit ? '#F3F4F6' : '#DBEAFE',
                            color: !canEdit ? '#9CA3AF' : '#3B82F6',
                            borderRadius: '8px',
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
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    {isSuperAdmin && (
                      <Tooltip
                        title={!canDelete ? 'Only NEW projects can be deleted' : ''}
                        placement="top"
                        arrow
                      >
                        <span>
                          <IconButton
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onDelete && canDelete) {
                                onDelete(project);
                              }
                            }}
                            disabled={!canDelete}
                            sx={{
                              bgcolor: !canDelete ? '#F3F4F6' : '#FEE2E2',
                              color: !canDelete ? '#9CA3AF' : '#EF4444',
                              borderRadius: '8px',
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
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    )}
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Box>

        {/* Pagination - Inside Container */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            px: 3,
            py: 2.5,
            bgcolor: 'white',
            flexShrink: 0,
          }}
        >
          <Typography sx={{ fontSize: '0.875rem', color: '#6B7280' }}>
            Showing {startIndex + 1} to {endIndex} of {totalCount} results
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            {/* Previous Arrow */}
            <Box
              onClick={currentPageNum === 1 ? undefined : handlePreviousPage}
              sx={{
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '6px',
                border: '1px solid #D1D5DB',
                bgcolor: 'white',
                cursor: currentPageNum === 1 ? 'not-allowed' : 'pointer',
                color: currentPageNum === 1 ? '#D1D5DB' : '#6B7280',
                '&:hover': {
                  bgcolor: currentPageNum === 1 ? 'white' : '#F9FAFB',
                },
              }}
            >
              &lt;
            </Box>

            {/* Page Numbers */}
            {[...Array(Math.min(totalPages, 3))].map((_, idx) => {
              const pageNum = idx + 1;
              return (
                <Box
                  key={pageNum}
                  onClick={() => {
                    if (pagination) {
                      pagination.onPageChange(null, pageNum - 1);
                    } else {
                      setCurrentPage(pageNum);
                    }
                  }}
                  sx={{
                    width: 32,
                    height: 32,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: currentPageNum === pageNum ? '#3B82F6' : '#D1D5DB',
                    bgcolor: currentPageNum === pageNum ? '#3B82F6' : 'white',
                    color: currentPageNum === pageNum ? 'white' : '#374151',
                    fontSize: '0.875rem',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    '&:hover': {
                      bgcolor: currentPageNum === pageNum ? '#3B82F6' : '#F9FAFB',
                    },
                  }}
                >
                  {pageNum}
                </Box>
              );
            })}

            {/* Next Arrow */}
            <Box
              onClick={currentPageNum === totalPages ? undefined : handleNextPage}
              sx={{
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '6px',
                border: '1px solid #D1D5DB',
                bgcolor: 'white',
                cursor: currentPageNum === totalPages ? 'not-allowed' : 'pointer',
                color: currentPageNum === totalPages ? '#D1D5DB' : '#6B7280',
                '&:hover': {
                  bgcolor: currentPageNum === totalPages ? 'white' : '#F9FAFB',
                },
              }}
            >
              &gt;
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

export default ProjectTable;
