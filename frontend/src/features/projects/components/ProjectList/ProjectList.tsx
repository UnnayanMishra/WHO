/**
 * Project List Component
 * Displays a grid of project cards
 */
import React from 'react';
import { Box, Grid, Typography, CircularProgress } from '@mui/material';
import { ProjectCard } from '../ProjectCard';
import { Project } from '../../types/project.types';
import { Alert } from '@components/wrappers';

/**
 * Props for ProjectList component
 */
interface ProjectListProps {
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
   * Handler for project card click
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
}

/**
 * Project List Component
 * Displays projects in a grid layout, sorted by newest first
 * @param props - Component props
 * @returns JSX Element
 */
export const ProjectList: React.FC<ProjectListProps> = ({
  projects,
  loading = false,
  error = null,
  onProjectClick,
  onEdit,
  onDelete,
}) => {
  /**
   * Sorted projects (newest first)
   */
  const sortedProjects = [...projects].sort((a, b) => {
    const dateA = new Date(a.createdAt).getTime();
    const dateB = new Date(b.createdAt).getTime();
    return dateB - dateA; // Newest first
  });

  /**
   * Loading state
   */
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  /**
   * Error state
   */
  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {error.message || 'Failed to load projects'}
      </Alert>
    );
  }

  /**
   * Empty state
   */
  if (sortedProjects.length === 0) {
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

  /**
   * Render project list
   */
  return (
    <Grid container spacing={3}>
      {sortedProjects.map((project) => (
        <Grid item xs={12} sm={6} md={4} key={project.id}>
          <ProjectCard
            project={project}
            onClick={onProjectClick ? () => onProjectClick(project) : undefined}
            onEdit={onEdit ? () => onEdit(project) : undefined}
            onDelete={onDelete ? () => onDelete(project) : undefined}
          />
        </Grid>
      ))}
    </Grid>
  );
};

export default ProjectList;

