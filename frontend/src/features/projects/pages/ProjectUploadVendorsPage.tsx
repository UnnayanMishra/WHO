/**
 * Project Upload Vendors Page - Step 3: Upload Vendor Proposals
 * Matches rfp-wizard Vendors UI exactly
 */
import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, Typography, CircularProgress } from '@mui/material';
import { ArrowLeft, PlayArrow } from '@mui/icons-material';
import { Button } from '@components/wrappers';
import { ProjectEditStepper } from '../components/ProjectEditStepper';
import { UploadVendorProposalStep } from '../components/UploadVendorProposalStep';
import { ProjectFormValues } from '../types/project.types';
import { useFetchProject } from '../hooks/useProjects';
import { useNotification } from '@hooks/useNotification';
import { vendorService } from '../services/vendor.service';

export const ProjectUploadVendorsPage: React.FC = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showSuccess, showError } = useNotification();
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

  const [eligibilityResults, setEligibilityResults] = React.useState<any>(null);
  const [runningTest, setRunningTest] = React.useState(false);

  const handleBack = () => {
    navigate(`/projects/${projectId}/upload-rfp`);
  };

  const handleRunEligibility = async () => {
    if (!projectId) {
      showError('Project ID is missing');
      return;
    }

    setRunningTest(true);
    try {
      const results = await vendorService.runEligibilityTest(projectId, false);
      console.log('Eligibility test results received:', results);
      setEligibilityResults(results);
      showSuccess('Eligibility test completed successfully');
    } catch (error: any) {
      console.error('Eligibility test error:', error);
      showError(error?.response?.data?.message || 'Failed to run eligibility test');
    } finally {
      setRunningTest(false);
    }
  };

  const handleFinish = () => {
    showSuccess('Project updated successfully!');
    navigate('/projects');
  };

  if (isLoading) {
    return (
      <Box sx={{ minHeight: '100vh', bgcolor: '#f9fafb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f9fafb', py: 4 }}>
      <Box sx={{ maxWidth: '1152px', mx: 'auto', px: { xs: 2, sm: 3, lg: 4 } }}>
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
          Back to Upload RFP
        </Button>

        {/* Stepper */}
        <ProjectEditStepper currentStep={3} />

        {/* Project Header */}
        <Box sx={{ mb: 3 }}>
          <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: '#111827' }}>
            {project?.name}
          </Typography>
          <Typography sx={{ mt: 0.5, fontSize: '0.875rem', color: '#6b7280' }}>
            {project?.description}
          </Typography>
        </Box>

        {/* Upload Vendor Component */}
        <UploadVendorProposalStep
          values={formValues}
          onChange={(values) => setFormValues({ ...formValues, ...values })}
          projectId={projectId}
          onRunEligibilityTestReady={() => {}}
          eligibilityResults={eligibilityResults}
        />

        {/* Navigation Buttons */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
          <Button
            variant="outlined"
            onClick={handleBack}
            sx={{
              textTransform: 'none',
              borderColor: '#d1d5db',
              color: '#374151',
              '&:hover': { borderColor: '#9ca3af', bgcolor: 'transparent' },
            }}
          >
            <ArrowLeft sx={{ mr: 1, fontSize: '1rem' }} />
            Back
          </Button>
          <Button
            variant="contained"
            onClick={handleRunEligibility}
            disabled={runningTest}
            sx={{
              textTransform: 'none',
              bgcolor: '#10b981',
              '&:hover': { bgcolor: '#059669' },
              '&:disabled': { bgcolor: '#9ca3af' },
            }}
          >
            {runningTest ? (
              <>
                <CircularProgress size={16} sx={{ mr: 1, color: '#fff' }} />
                Running Test...
              </>
            ) : (
              <>
                <PlayArrow sx={{ mr: 1, fontSize: '1rem' }} />
                Run Eligibility
              </>
            )}
          </Button>
        </Box>
      </Box>
    </Box>
  );
};

export default ProjectUploadVendorsPage;
