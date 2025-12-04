/**
 * Project Edit Page - Step 1: Project Details
 * Matches rfp-wizard CreateProject UI exactly
 */
import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, Typography, CircularProgress } from '@mui/material';
import { ArrowLeft, ArrowRight } from '@mui/icons-material';
import { Button, Card } from '@components/wrappers';
import { ProjectDetailsStep } from '../components/ProjectDetailsStep';
import { ProjectEditStepper } from '../components/ProjectEditStepper';
import { ProjectFormValues, UpdateProjectRequest } from '../types/project.types';
import { useFetchProject, useUpdateProject } from '../hooks/useProjects';
import { useNotification } from '@hooks/useNotification';
import { useAuthStore } from '@store/auth.store';

export const ProjectEditPage: React.FC = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showError, showSuccess } = useNotification();
  const { user } = useAuthStore();

  const [formValues, setFormValues] = useState<ProjectFormValues | null>(null);
  const [errors, setErrors] = useState<any>({});

  // Check if user is superadmin
  const userRole =
    typeof user?.role === 'string'
      ? user.role
      : Array.isArray(user?.role)
      ? user.role[0]
      : Array.isArray(user?.roles)
      ? user.roles[0]
      : '';
  const isSuperAdmin = userRole?.toLowerCase() === 'superadmin' || userRole?.toUpperCase() === 'ADMIN';

  // Fetch project data
  const { data: project, isLoading } = useFetchProject(projectId || null);
  const updateProjectMutation = useUpdateProject();

  // Populate form when project data loads
  useEffect(() => {
    if (project) {
      const apiProject = project as any;

      let parsedDueDate: Date | null = null;
      if (apiProject.due_date) {
        const dateStr = apiProject.due_date;
        if (dateStr.includes('T')) {
          parsedDueDate = new Date(dateStr);
        } else {
          parsedDueDate = new Date(dateStr + 'T00:00:00');
        }
        if (isNaN(parsedDueDate.getTime())) {
          parsedDueDate = null;
        }
      }

      setFormValues({
        projectName: apiProject.name || apiProject.projectName || '',
        description: apiProject.description || '',
        dueDate: parsedDueDate,
        category_id: apiProject.category?.id || apiProject.category_id || '',
        users:
          apiProject.members && Array.isArray(apiProject.members) && apiProject.members.length > 0
            ? apiProject.members.map((member: any) => ({
                email: member.email || '',
                role:
                  member.project_role === 'rfp_manager' || member.project_role === 'PROJECT_MANAGER'
                    ? 'RFP_MANAGER'
                    : 'PANEL_MEMBER',
                user_id: member.user_id || member.id,
              }))
            : [],
        rfpDocuments: [],
        eligibilityCriteria: [],
        evaluationCriteria: [],
        vendors: [],
      });
    }
  }, [project]);

  const handleBack = () => {
    navigate('/projects');
  };

  const handleNext = async () => {
    if (!formValues || !projectId) return;

    const filteredUsers = (formValues.users || []).filter((user) => user.email && user.email.trim() !== '');

    const updateData: UpdateProjectRequest = {
      projectName: formValues.projectName.trim(),
      description: formValues.description?.trim() || undefined,
      dueDate: formValues.dueDate ? formValues.dueDate.toISOString() : new Date().toISOString(),
      category_id: formValues.category_id,
      users: filteredUsers,
    };

    try {
      await updateProjectMutation.mutateAsync({
        id: projectId,
        data: updateData,
      });
      showSuccess('Project updated successfully');
      navigate(`/projects/${projectId}/upload-rfp`);
    } catch (error) {
      // Error handled by mutation
    }
  };

  if (isLoading) {
    return (
      <Box sx={{ minHeight: '100vh', bgcolor: '#f9fafb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!formValues) {
    return (
      <Box sx={{ minHeight: '100vh', bgcolor: '#f9fafb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Typography>Project not found</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f9fafb', py: 4 }}>
      <Box sx={{ maxWidth: '896px', mx: 'auto', px: { xs: 2, sm: 3, lg: 4 } }}>
        {/* Back Button */}
        <Button
          variant="text"
          onClick={handleBack}
          sx={{
            mb: 2,
            color: '#6b7280',
            textTransform: 'none',
            fontSize: '0.875rem',
            '&:hover': { bgcolor: 'transparent', color: '#374151' },
          }}
        >
          <ArrowLeft sx={{ mr: 1, fontSize: '1rem' }} />
          Back to Projects
        </Button>

        {/* Stepper */}
        <ProjectEditStepper currentStep={1} />

        {/* Page Header */}
        <Box sx={{ mb: 3 }}>
          <Typography sx={{ fontSize: '1.875rem', fontWeight: 700, color: '#111827', lineHeight: 1.2 }}>
            {project?.name || 'Edit Project'}
          </Typography>
          <Typography sx={{ mt: 1, fontSize: '0.875rem', color: '#6b7280' }}>
            Get started by providing basic information about your RFP evaluation project
          </Typography>
        </Box>

        {/* Form Card */}
        <Card
          sx={{
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
          }}
        >
          <Box sx={{ p: 3, borderBottom: '1px solid #e5e7eb' }}>
            <Typography sx={{ fontSize: '1.125rem', fontWeight: 600, color: '#111827' }}>
              Project Information
            </Typography>
            <Typography sx={{ mt: 0.5, fontSize: '0.875rem', color: '#6b7280' }}>
              Enter the details for your RFP evaluation project
            </Typography>
          </Box>
          <Box sx={{ p: 3 }}>
            <ProjectDetailsStep
              values={formValues}
              onChange={(values) => setFormValues({ ...formValues, ...values })}
              errors={errors}
              isSuperAdmin={isSuperAdmin}
            />
          </Box>
        </Card>

        {/* Navigation Buttons */}
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 4 }}>
          <Button
            variant="outlined"
            onClick={() => navigate(`/projects/${projectId}/upload-rfp`)}
            disabled={updateProjectMutation.isPending}
            sx={{
              textTransform: 'none',
              borderColor: '#d1d5db',
              color: '#374151',
              '&:hover': { borderColor: '#9ca3af', bgcolor: 'transparent' },
            }}
          >
            Continue
          </Button>
          <Button
            variant="contained"
            onClick={handleNext}
            disabled={updateProjectMutation.isPending}
            sx={{
              textTransform: 'none',
              bgcolor: '#3b82f6',
              '&:hover': { bgcolor: '#2563eb' },
              '&:disabled': { bgcolor: '#9ca3af' },
            }}
          >
            {updateProjectMutation.isPending ? 'Updating...' : 'Save & Continue'}
          </Button>
        </Box>
      </Box>
    </Box>
  );
};

export default ProjectEditPage;
