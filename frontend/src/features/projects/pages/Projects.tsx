/**
 * Projects Page Component
 * Main page for managing RFP projects
 * Displays project list and handles create, edit, delete operations
 */
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Container, Box, Typography, Chip, IconButton, Drawer, Divider, Grid, CircularProgress } from '@mui/material';
import { Button, Dialog } from '@components/wrappers';
import { ProjectTable } from '../components/ProjectTable';
import { ProjectCard } from '../components/ProjectCard';
import { ProjectCreateWizard } from '../components/ProjectCreateWizard';
import { ProjectEditForm } from '../components/ProjectEditForm';
import { DeleteConfirmationModal } from '../components/DeleteConfirmationModal';
import { SuccessModal } from '../components/SuccessModal';
import { SearchBar } from '../components/SearchBar';
import { StatusFilter } from '../components/StatusFilter';
import { CategoryFilter } from '../components/CategoryFilter';
import { ClearFiltersButton } from '../components/ClearFiltersButton';
import { EmptyState } from '../components/EmptyState';
import {
  useFetchProjects,
  useCreateProject,
  useUpdateProject,
  useDeleteProject,
  useActiveCategories,
} from '../hooks/useProjects';
import { useProjectsSearchAndFilter } from '../hooks/useProjectsSearchAndFilter';
import { documentService } from '../services/document.service';
import { useNotification } from '@hooks/useNotification';
import {
  Project,
  ProjectFormValues,
  CreateProjectRequest,
  UpdateProjectRequest,
} from '../types/project.types';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import MenuIcon from '@mui/icons-material/Menu';
import FilterListIcon from '@mui/icons-material/FilterList';

/**
 * Projects Page Component
 * Homepage for RFP Managers to manage their projects
 * @returns JSX Element
 */
const Projects: React.FC = () => {
  const navigate = useNavigate();

  /**
   * State for create dialog
   */
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);

  /**
   * State to track if project was successfully created (for step 0)
   */
  const [projectCreated, setProjectCreated] = useState(false);
  
  /**
   * State to store the created project ID
   */
  const [createdProjectId, setCreatedProjectId] = useState<string | undefined>(undefined);

  /**
   * State to store the selected project ID for viewing/editing in create dialog
   */
  const [selectedProjectIdForCreate, setSelectedProjectIdForCreate] = useState<string | undefined>(undefined);

  /**
   * State for edit dialog
   */
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  /**
   * State for delete confirmation dialog
   */
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  /**
   * State for success modal
   */
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);

  /**
   * Currently selected project for edit/delete
   */
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  /**
   * Pagination state
   */
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(6);

  /**
   * Filter drawer state
   */
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);

  /**
   * Search and filter hook
   * Manages search text, status filter, and category filter with session persistence
   */
  const {
    searchText,
    status,
    categoryId,
    setSearchText,
    setStatus,
    setCategoryId,
    clearFilters,
    hasActiveFilters,
    queryParams,
  } = useProjectsSearchAndFilter();

  /**
   * Fetch projects hook with pagination and filters
   */
  const { data, isLoading, error } = useFetchProjects({
    page: page + 1, // API uses 1-based page numbers
    page_size: pageSize,
    sort_by: 'created_at',
    sort_order: 'desc',
    ...queryParams,
  });

  const projects = data?.projects || [];
  const totalCount = data?.total || 0;

  /**
   * Fetch categories for displaying filter chips
   */
  const { data: categories = [] } = useActiveCategories();

  /**
   * Create project mutation
   */
  const createProjectMutation = useCreateProject();

  /**
   * Notification hook
   */
  const { showError } = useNotification();

  /**
   * Update project mutation
   */
  const updateProjectMutation = useUpdateProject();

  /**
   * Delete project mutation
   */
  const deleteProjectMutation = useDeleteProject();

  /**
   * Handles opening create dialog or navigating to edit page
   * @param project - Optional project to view/edit (when called from Edit icon)
   */
  const handleOpenCreateDialog = (project?: Project) => {
    if (project) {
      // Navigate to edit page instead of opening modal
      navigate(`/projects/${project.id}/edit`);
    } else {
      // Open modal for creating new project
      setIsCreateDialogOpen(true);
      setProjectCreated(false);
      setCreatedProjectId(undefined);
      setSelectedProjectIdForCreate(undefined);
    }
  };

  /**
   * Handles closing create dialog
   */
  const handleCloseCreateDialog = () => {
    setIsCreateDialogOpen(false);
    setProjectCreated(false); // Reset when closing dialog
    setCreatedProjectId(undefined); // Reset project ID
    setSelectedProjectIdForCreate(undefined); // Reset selected project ID
  };

  /**
   * Handles project creation or update
   * @param values - Form values
   * @param isFinalStep - Whether this is the final step (step 2)
   */
  const handleCreateProject = async (values: ProjectFormValues, isFinalStep: boolean = false) => {
    // Check if we're updating an existing project
    const isUpdateMode = !!selectedProjectIdForCreate;

    // Validate users array (users are optional, but if provided, they must be valid)
    const validUsers = (values.users || []).filter(
      (user) => user.email && user.email.trim() !== '' && user.role
    );

    // Set default due date if not provided (30 days from now)
    const dueDate =
      values.dueDate ||
      (() => {
        const date = new Date();
        date.setDate(date.getDate() + 30);
        return date;
      })();

    try {
      if (isUpdateMode) {
        // Update existing project
        const updateData: UpdateProjectRequest = {
          projectName: values.projectName.trim(),
          description: values.description?.trim() || undefined,
          dueDate: dueDate.toISOString(),
          category_id: values.category_id,
          users: validUsers,
        };

        await updateProjectMutation.mutateAsync({
          id: selectedProjectIdForCreate,
          data: updateData,
        });

        // Set projectCreated to true so user can proceed to step 2
        // Store the project ID for use in subsequent steps
        setCreatedProjectId(selectedProjectIdForCreate);
        setProjectCreated(true);

        // Only close dialog if this is the final step (step 2)
        if (isFinalStep) {
          handleCloseCreateDialog();
        }
      } else {
        // Create new project
        const createData: CreateProjectRequest = {
          projectName: values.projectName.trim(),
          description: values.description?.trim() || undefined,
          dueDate: dueDate.toISOString(),
          category_id: values.category_id,
          users: validUsers, // Can be empty array
        };

        // Create the project first (only if not already created)
        let createdProject;
        if (!projectCreated) {
          createdProject = await createProjectMutation.mutateAsync(createData);
          
          // Ensure we have a valid project with an id
          if (!createdProject || !createdProject.id) {
            throw new Error('Project creation failed: Invalid response from server');
          }
          
          const projectId = createdProject.id;

          // Store the project ID for use in subsequent steps
          setCreatedProjectId(projectId);

          // Mark project as created (for step 0, this allows navigation to next step)
          // This state update will trigger a re-render and show the "Next" button
          setProjectCreated(true);

          // Upload RFP documents if any (only if we're past step 0)
          if (values.rfpDocuments && values.rfpDocuments.length > 0) {
            try {
              const files = values.rfpDocuments.map((doc) => doc.file);
              await documentService.uploadDocuments(projectId, files);
            } catch (uploadError: any) {
              showError('Project created but failed to upload some documents');
            }
          }

          // Upload scoring guideline if any (only if we're past step 0)
          if (values.scoringGuideline) {
            try {
              await documentService.uploadDocument(projectId, values.scoringGuideline.file);
            } catch (uploadError: any) {
              showError('Project created but failed to upload scoring guideline');
            }
          }
        } else {
          // Project already created, just handle document uploads for subsequent steps
          // Note: We would need projectId here, but for now we'll handle this differently
          // This is a simplified approach - in a real scenario, you might want to store the projectId
        }

        // Close dialog if this is the final step
        if (isFinalStep) {
          handleCloseCreateDialog();
        }
      }
    } catch (error: any) {
      // Error is handled by the hook's onError callback
      if (!isUpdateMode) {
        setProjectCreated(false); // Reset on error
        setCreatedProjectId(undefined); // Reset project ID on error
      }
    }
  };


  /**
   * Handles closing edit dialog
   */
  const handleCloseEditDialog = () => {
    setIsEditDialogOpen(false);
    setSelectedProject(null);
  };

  /**
   * Handles project update
   * @param values - Form values
   */
  const handleUpdateProject = async (values: ProjectFormValues) => {
    if (!selectedProject || !values.dueDate) {
      return;
    }

    const updateData: UpdateProjectRequest = {
      projectName: values.projectName,
      description: values.description || undefined,
      dueDate: values.dueDate.toISOString(),
      rfpType: selectedProject.rfpType, // Keep existing rfpType from project
      users: values.users,
    };

    try {
      await updateProjectMutation.mutateAsync({
        id: selectedProject.id,
        data: updateData,
      });
      handleCloseEditDialog();
    } catch (error) {
      // Error is handled by the hook's onError callback
    }
  };

  /**
   * Handles opening delete confirmation dialog
   * @param project - Project to delete
   */
  const handleOpenDeleteDialog = (project: Project) => {
    setSelectedProject(project);
    setIsDeleteDialogOpen(true);
  };

  /**
   * Handles closing delete confirmation dialog
   */
  const handleCloseDeleteDialog = () => {
    setIsDeleteDialogOpen(false);
    setSelectedProject(null);
  };

  /**
   * Handles project deletion
   */
  const handleDeleteProject = async () => {
    if (!selectedProject) {
      return;
    }

    try {
      await deleteProjectMutation.mutateAsync(selectedProject.id);
      handleCloseDeleteDialog();
      // Show success modal after successful deletion
      setIsSuccessModalOpen(true);
    } catch (error) {
      // Error is handled by the hook's onError callback
    }
  };

  /**
   * Handles closing success modal
   */
  const handleCloseSuccessModal = () => {
    setIsSuccessModalOpen(false);
    setSelectedProject(null);
  };

  /**
   * Handles project card click
   * @param project - Clicked project
   */
  const handleProjectClick = (_project: Project) => {
    // Can be extended to navigate to project details page
  };

  /**
   * Handle clear filters - also reset pagination to first page
   */
  const handleClearFilters = () => {
    clearFilters();
    setPage(0); // Reset to first page when clearing filters
  };

  /**
   * Handles pagination change
   */
  const handlePageChange = (_event: unknown, newPage: number) => {
    setPage(newPage);
  };

  /**
   * Handles page size change
   */
  const handlePageSizeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setPageSize(parseInt(event.target.value, 10));
    setPage(0); // Reset to first page when page size changes
  };

  /**
   * Reset pagination when filters change
   */
  React.useEffect(() => {
    setPage(0);
  }, [searchText, status, categoryId]);

  /**
   * Auto-close modal when project is successfully created (only in create mode, not edit mode)
   */
  React.useEffect(() => {
    if (projectCreated && !selectedProjectIdForCreate && isCreateDialogOpen) {
      // Close the modal after a short delay to allow user to see success state
      const timer = setTimeout(() => {
        handleCloseCreateDialog();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [projectCreated, selectedProjectIdForCreate, isCreateDialogOpen]);

  return (
    <>
      <Box sx={{ minHeight: '100%', bgcolor: '#F5F5F7', py: 2, px: { xs: 2, sm: 3, md: 4 } }}>
        {/* Outer Container - Header Section */}
        <Box
          sx={{
            bgcolor: 'white',
            borderRadius: '12px',
            p: 3,
            border: '1px solid #D1D5DB',
            mb: 3,
          }}
        >
          {/* Page Header - Left side with Title, Right side with Search, Filters and Button */}
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 2,
              flexWrap: 'wrap',
            }}
          >
            {/* Left side - Title and Subtitle */}
            <Box sx={{ minWidth: 0, flex: '1 1 auto' }}>
              <Typography
                variant="h5"
                component="h1"
                sx={{
                  fontWeight: 700,
                  mb: 0.25,
                  color: '#111827',
                  fontSize: '1.5rem',
                }}
              >
                Projects
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  color: '#6B7280',
                  fontSize: '0.9rem',
                }}
              >
                Manage and track all your RFP projects in one place
              </Typography>
            </Box>

            {/* Right side - Search, Filters and Create Button (Desktop) */}
            <Box
              sx={{
                display: { xs: 'none', lg: 'flex' },
                alignItems: 'center',
                gap: 2,
              }}
            >
              {/* Search Bar */}
              <SearchBar
                value={searchText}
                onChange={setSearchText}
                placeholder="Search projects..."
              />

              {/* Status Filter */}
              <StatusFilter value={status} onChange={setStatus} />

              {/* Category Filter */}
              <CategoryFilter value={categoryId} onChange={setCategoryId} />

              {/* New Project Button */}
              <Button
                variant="contained"
                startIcon={<span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>+</span>}
                onClick={() => handleOpenCreateDialog()}
                sx={{
                  bgcolor: '#3B82F6',
                  color: 'white',
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 2.5,
                  py: 1,
                  height: 38,
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  boxShadow: 'none',
                  whiteSpace: 'nowrap',
                  '&:hover': {
                    bgcolor: '#2563EB',
                    boxShadow: 'none',
                  },
                }}
              >
                New Project
              </Button>
            </Box>

            {/* Right side - Hamburger Menu (Mobile/Tablet) */}
            <Box
              sx={{
                display: { xs: 'flex', lg: 'none' },
                alignItems: 'center',
                gap: 2,
              }}
            >
              {/* Filters Button (Hamburger Menu) */}
              <IconButton
                onClick={() => setIsFilterDrawerOpen(true)}
                sx={{
                  bgcolor: '#E5E7EB',
                  color: '#3B82F6',
                  borderRadius: '8px',
                  width: 38,
                  height: 38,
                  '&:hover': {
                    bgcolor: '#D1D5DB',
                  },
                }}
              >
                <FilterListIcon />
              </IconButton>

              {/* New Project Button */}
              <Button
                variant="contained"
                startIcon={<span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>+</span>}
                onClick={() => handleOpenCreateDialog()}
                sx={{
                  bgcolor: '#3B82F6',
                  color: 'white',
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 2.5,
                  py: 1,
                  height: 38,
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  boxShadow: 'none',
                  whiteSpace: 'nowrap',
                  '&:hover': {
                    bgcolor: '#2563EB',
                    boxShadow: 'none',
                  },
                }}
              >
                New Project
              </Button>
            </Box>
          </Box>
        </Box>

        {/* Inner Container - Card Grid Section */}
        <Box
          sx={{
            bgcolor: 'white',
            borderRadius: '12px',
            p: 3,
            border: '1px solid #D1D5DB',
          }}
        >
          {/* Loading State */}
          {isLoading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
              <CircularProgress />
            </Box>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <Box sx={{ textAlign: 'center', py: 8 }}>
              <Typography sx={{ color: '#EF4444' }}>
                {error.message || 'Failed to load projects'}
              </Typography>
            </Box>
          )}

          {/* Empty State */}
          {!isLoading && !error && projects.length === 0 && <EmptyState />}

          {/* Project Cards Grid */}
          {!isLoading && !error && projects.length > 0 && (
            <Grid container spacing={{ xs: 2, sm: 2.5, md: 3 }}>
              {projects.map((project) => (
                <Grid item xs={12} sm={6} md={4} key={project.id}>
                  <ProjectCard
                    project={project}
                    onClick={() => handleOpenCreateDialog(project)}
                    onEdit={() => handleOpenCreateDialog(project)}
                    onDelete={() => handleOpenDeleteDialog(project)}
                  />
                </Grid>
              ))}
            </Grid>
          )}

          {/* Pagination Controls */}
          {!isLoading && !error && projects.length > 0 && (
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                mt: 4,
              }}
            >
              <Typography sx={{ fontSize: '0.875rem', color: '#6B7280' }}>
                Showing {page * pageSize + 1} to {Math.min((page + 1) * pageSize, totalCount)} of {totalCount} results
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                {/* Previous Arrow */}
                <Box
                  onClick={page === 0 ? undefined : () => setPage(page - 1)}
                  sx={{
                    width: 32,
                    height: 32,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '6px',
                    border: '1px solid #D1D5DB',
                    bgcolor: 'white',
                    cursor: page === 0 ? 'not-allowed' : 'pointer',
                    color: page === 0 ? '#D1D5DB' : '#6B7280',
                    '&:hover': {
                      bgcolor: page === 0 ? 'white' : '#F9FAFB',
                    },
                  }}
                >
                  &lt;
                </Box>

                {/* Page Numbers */}
                {[...Array(Math.min(Math.ceil(totalCount / pageSize), 3))].map((_, idx) => {
                  const pageNum = idx + 1;
                  return (
                    <Box
                      key={pageNum}
                      onClick={() => setPage(pageNum - 1)}
                      sx={{
                        width: 32,
                        height: 32,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '6px',
                        border: '1px solid',
                        borderColor: page + 1 === pageNum ? '#3B82F6' : '#D1D5DB',
                        bgcolor: page + 1 === pageNum ? '#3B82F6' : 'white',
                        color: page + 1 === pageNum ? 'white' : '#374151',
                        fontSize: '0.875rem',
                        fontWeight: 500,
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        '&:hover': {
                          bgcolor: page + 1 === pageNum ? '#3B82F6' : '#F9FAFB',
                        },
                      }}
                    >
                      {pageNum}
                    </Box>
                  );
                })}

                {/* Next Arrow */}
                <Box
                  onClick={page >= Math.ceil(totalCount / pageSize) - 1 ? undefined : () => setPage(page + 1)}
                  sx={{
                    width: 32,
                    height: 32,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '6px',
                    border: '1px solid #D1D5DB',
                    bgcolor: 'white',
                    cursor: page >= Math.ceil(totalCount / pageSize) - 1 ? 'not-allowed' : 'pointer',
                    color: page >= Math.ceil(totalCount / pageSize) - 1 ? '#D1D5DB' : '#6B7280',
                    '&:hover': {
                      bgcolor: page >= Math.ceil(totalCount / pageSize) - 1 ? 'white' : '#F9FAFB',
                    },
                  }}
                >
                  &gt;
                </Box>
              </Box>
            </Box>
          )}
        </Box>
      </Box>

      {/* Create Project Dialog */}
      <Dialog
        open={isCreateDialogOpen}
        onClose={handleCloseCreateDialog}
        maxWidth="lg"
        title=""
        showActions={false}
        fullWidth
        PaperProps={{
          sx: {
            backgroundColor: 'transparent',
            boxShadow: 'none',
            overflow: 'hidden',
            maxHeight: '90vh',
          }
        }}
        sx={{
          '& .MuiDialog-container': {
            backdropFilter: 'blur(4px)',
            alignItems: 'center',
          },
          '& .MuiDialog-paper': {
            overflow: 'hidden',
            maxHeight: '90vh',
          },
          '& .MuiDialogContent-root': {
            overflow: 'hidden',
            '&::-webkit-scrollbar': {
              display: 'none',
            },
            msOverflowStyle: 'none',
            scrollbarWidth: 'none',
          },
        }}
      >
        <ProjectCreateWizard
          onSubmit={handleCreateProject}
          onCancel={handleCloseCreateDialog}
          loading={createProjectMutation.isPending}
          projectCreated={projectCreated}
          projectId={createdProjectId}
          selectedProjectId={selectedProjectIdForCreate}
        />
      </Dialog>

      {/* Edit Project Dialog */}
      {selectedProject && (
        <Dialog
          open={isEditDialogOpen}
          onClose={handleCloseEditDialog}
          maxWidth="md"
          title={selectedProject.id ? "Edit Project" : "New Project"}
          showActions={false}
        >
          <ProjectEditForm
            project={selectedProject}
            onSubmit={handleUpdateProject}
            onCancel={handleCloseEditDialog}
            loading={updateProjectMutation.isPending}
          />
        </Dialog>
      )}

      {/* Delete Confirmation Dialog */}
      {selectedProject && (
        <DeleteConfirmationModal
          open={isDeleteDialogOpen}
          projectName={selectedProject.projectName}
          onClose={handleCloseDeleteDialog}
          onConfirm={handleDeleteProject}
          loading={deleteProjectMutation.isPending}
        />
      )}

      {/* Success Modal */}
      <SuccessModal
        open={isSuccessModalOpen}
        title="Success"
        message="Project has been deleted successfully!"
        onClose={handleCloseSuccessModal}
      />

      {/* Filter Drawer */}
      <Drawer
        anchor="right"
        open={isFilterDrawerOpen}
        onClose={() => setIsFilterDrawerOpen(false)}
        PaperProps={{
          sx: {
            width: 320,
            p: 3,
            bgcolor: 'white',
          },
        }}
      >
        {/* Drawer Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <FilterListIcon sx={{ color: '#3B82F6' }} />
            <Typography
              variant="h6"
              sx={{
                fontWeight: 600,
                color: '#111827',
              }}
            >
              Filters
            </Typography>
          </Box>
          <IconButton
            onClick={() => setIsFilterDrawerOpen(false)}
            sx={{
              color: '#6B7280',
              '&:hover': {
                bgcolor: '#F3F4F6',
              },
            }}
          >
            <CloseIcon />
          </IconButton>
        </Box>

        <Divider sx={{ mb: 3 }} />

        {/* Filter Content */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Search Bar */}
          <Box>
            <Typography
              sx={{
                fontSize: '0.875rem',
                fontWeight: 600,
                color: '#374151',
                mb: 1,
              }}
            >
              Search Projects
            </Typography>
            <SearchBar
              value={searchText}
              onChange={setSearchText}
              placeholder="Search projects..."
              sx={{ width: '100%' }}
            />
          </Box>

          {/* Status Filter */}
          <Box>
            <Typography
              sx={{
                fontSize: '0.875rem',
                fontWeight: 600,
                color: '#374151',
                mb: 1,
              }}
            >
              Status
            </Typography>
            <StatusFilter
              value={status}
              onChange={setStatus}
              sx={{ width: '100%' }}
            />
          </Box>

          {/* Category Filter */}
          <Box>
            <Typography
              sx={{
                fontSize: '0.875rem',
                fontWeight: 600,
                color: '#374151',
                mb: 1,
              }}
            >
              Category
            </Typography>
            <CategoryFilter
              value={categoryId}
              onChange={setCategoryId}
              sx={{ width: '100%' }}
            />
          </Box>
        </Box>
      </Drawer>
    </>
  );
};

export default Projects;
