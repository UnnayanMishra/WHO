/**
 * Project Edit Page - Step 1
 * Full page view for editing project details
 * Follows the rfp-wizard pattern
 */
import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, Typography, Container, CircularProgress } from '@mui/material';
import { ArrowLeft, ArrowRight, Check } from '@mui/icons-material';
import { Button } from '@components/wrappers';
import { ProjectDetailsStep } from '../components/ProjectDetailsStep';
import { ProjectFormValues, UpdateProjectRequest } from '../types/project.types';
import { useFetchProject, useUpdateProject } from '../hooks/useProjects';
import { useNotification } from '@hooks/useNotification';
import { useAuthStore } from '@store/auth.store';

// Stepper Component
const ProjectEditStepper: React.FC<{ currentStep: number }> = ({ currentStep }) => {
  const steps = [
    { id: 1, label: 'Project Details', description: 'Basic Info' },
    { id: 2, label: 'Upload RFP Document', description: 'RFP Files' },
    { id: 3, label: 'Upload Vendor Proposal', description: 'Proposals' },
  ];

  const getStepStatus = (stepIndex: number) => {
    if (stepIndex < currentStep - 1) return 'completed';
    if (stepIndex === currentStep - 1) return 'current';
    return 'pending';
  };

  const getStepStyles = (status: string) => {
    switch (status) {
      case 'completed':
        return {
          circle: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
          line: '#10b981',
          text: '#059669',
        };
      case 'current':
        return {
          circle: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          line: '#e5e7eb',
          text: '#667eea',
        };
      default:
        return {
          circle: '#e5e7eb',
          line: '#e5e7eb',
          text: '#9ca3af',
        };
    }
  };

  return (
    <Box
      sx={{
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        borderRadius: 3,
        p: 4,
        mb: 4,
      }}
    >
      <Typography variant="h6" sx={{ textAlign: 'center', color: 'white', mb: 1 }}>
        Edit Project
      </Typography>
      <Typography variant="body2" sx={{ textAlign: 'center', color: 'rgba(255,255,255,0.8)', mb: 4 }}>
        Step {currentStep} of {steps.length}
      </Typography>

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
        {steps.map((step, index) => {
          const status = getStepStatus(index);
          const styles = getStepStyles(status);
          const isLast = index === steps.length - 1;

          return (
            <Box key={step.id} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative' }}>
              {!isLast && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: 24,
                    left: '50%',
                    right: '-50%',
                    height: 2,
                    bgcolor: styles.line,
                    zIndex: 0,
                  }}
                />
              )}
              <Box
                sx={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  background: styles.circle,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 1,
                  mb: 1,
                  border: status === 'current' ? '3px solid rgba(255,255,255,0.3)' : 'none',
                }}
              >
                {status === 'completed' ? (
                  <Check sx={{ color: 'white', fontSize: 28 }} />
                ) : (
                  <Typography sx={{ color: status === 'current' ? 'white' : '#6b7280', fontWeight: 600 }}>
                    {step.id}
                  </Typography>
                )}
              </Box>
              <Typography
                variant="body2"
                sx={{
                  color: status === 'current' ? 'white' : 'rgba(255,255,255,0.7)',
                  fontWeight: status === 'current' ? 600 : 400,
                  textAlign: 'center',
                }}
              >
                {step.label}
              </Typography>
              <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)', textAlign: 'center' }}>
                {step.description}
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};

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

  const handleNext = () => {
    navigate(`/projects/${projectId}/upload-rfp`);
  };

  const handleSubmit = async () => {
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
      handleNext();
    } catch (error) {
      // Error handled by mutation
    }
  };

  if (isLoading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (!formValues) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Typography>Project not found</Typography>
      </Container>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f7', py: 4 }}>
      <Container maxWidth="lg">
        {/* Back Button */}
        <Button
          variant="text"
          startIcon={<ArrowLeft />}
          onClick={handleBack}
          sx={{ mb: 2, color: '#667eea' }}
        >
          Back to Projects
        </Button>

        {/* Stepper */}
        <ProjectEditStepper currentStep={1} />

        {/* Project Header */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="h4" fontWeight={700}>
            {project?.name}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {project?.description}
          </Typography>
        </Box>

        {/* Form Card */}
        <Box
          sx={{
            bgcolor: 'white',
            borderRadius: 3,
            p: 4,
            boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          }}
        >
          <ProjectDetailsStep
            values={formValues}
            onChange={(values) => setFormValues({ ...formValues, ...values })}
            errors={errors}
            isSuperAdmin={isSuperAdmin}
          />
        </Box>

        {/* Navigation */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
          <Button variant="outlined" onClick={handleBack} startIcon={<ArrowLeft />}>
            Back
          </Button>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="contained"
              onClick={handleSubmit}
              disabled={updateProjectMutation.isPending}
              sx={{
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                '&:hover': { background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)' },
              }}
            >
              {updateProjectMutation.isPending ? 'Updating...' : 'Update & Next'}
            </Button>
          </Box>
        </Box>
      </Container>
    </Box>
  );
};

export default ProjectEditPage;
