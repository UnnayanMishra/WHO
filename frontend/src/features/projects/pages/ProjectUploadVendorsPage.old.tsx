/**
 * Project Upload Vendors Page - Step 3
 * Full page view for uploading vendor proposals
 * Follows the rfp-wizard pattern
 */
import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, Typography, Container, CircularProgress } from '@mui/material';
import { ArrowLeft, Check } from '@mui/icons-material';
import { Button } from '@components/wrappers';
import { UploadVendorProposalStep } from '../components/UploadVendorProposalStep';
import { ProjectFormValues } from '../types/project.types';
import { useFetchProject } from '../hooks/useProjects';
import { useNotification } from '@hooks/useNotification';

// Stepper Component (reused)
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

export const ProjectUploadVendorsPage: React.FC = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showSuccess } = useNotification();
  const { data: project, isLoading } = useFetchProject(projectId || null);

  const [formValues, setFormValues] = React.useState<ProjectFormValues>({
    projectName: '',
    description: '',
    dueDate: null,
    category_id: '',
    users: [],
    rfpDocuments: [],
    eligibilityCriteria: [],
    evaluationCriteria: [],
    vendors: [],
  });

  const handleBack = () => {
    navigate(`/projects/${projectId}/upload-rfp`);
  };

  const handleFinish = () => {
    showSuccess('Project updated successfully!');
    navigate('/projects');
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

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f7', py: 4 }}>
      <Container maxWidth="lg">
        {/* Back Button */}
        <Button
          variant="text"
          startIcon={<ArrowLeft />}
          onClick={() => navigate('/projects')}
          sx={{ mb: 2, color: '#667eea' }}
        >
          Back to Projects
        </Button>

        {/* Stepper */}
        <ProjectEditStepper currentStep={3} />

        {/* Project Header */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="h4" fontWeight={700}>
            {project?.name}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {project?.description}
          </Typography>
        </Box>

        {/* Upload Vendor Component */}
        <UploadVendorProposalStep
          values={formValues}
          onChange={(values) => setFormValues({ ...formValues, ...values })}
          projectId={projectId}
          onRunEligibilityTestReady={() => {}}
        />

        {/* Navigation */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
          <Button variant="outlined" onClick={handleBack} startIcon={<ArrowLeft />}>
            Back
          </Button>
          <Button
            variant="contained"
            onClick={handleFinish}
            sx={{
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              '&:hover': { background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)' },
            }}
          >
            Finish
          </Button>
        </Box>
      </Container>
    </Box>
  );
};

export default ProjectUploadVendorsPage;
