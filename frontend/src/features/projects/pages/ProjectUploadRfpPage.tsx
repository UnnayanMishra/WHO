/**
 * Project Upload RFP Page - Step 2: Upload RFP Documents
 * Matches rfp-wizard UploadRFP UI exactly
 */
import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, Typography, CircularProgress } from '@mui/material';
import { ArrowLeft, ArrowRight } from '@mui/icons-material';
import { Button } from '@components/wrappers';
import { ProjectEditStepper } from '../components/ProjectEditStepper';
import { UploadRfpDocumentStep } from '../components/UploadRfpDocumentStep';
import { ProjectFormValues } from '../types/project.types';
import { useFetchProject } from '../hooks/useProjects';

export const ProjectUploadRfpPage: React.FC = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const navigate = useNavigate();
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
    navigate(`/projects/${projectId}/edit`);
  };

  const handleNext = () => {
    navigate(`/projects/${projectId}/upload-vendors`);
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
          Back to Project Details
        </Button>

        {/* Stepper */}
        <ProjectEditStepper currentStep={2} />

        {/* Project Header */}
        <Box sx={{ mb: 3 }}>
          <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: '#111827' }}>
            {project?.name}
          </Typography>
          <Typography sx={{ mt: 0.5, fontSize: '0.875rem', color: '#6b7280' }}>
            {project?.description}
          </Typography>
        </Box>

        {/* Upload RFP Component */}
        <UploadRfpDocumentStep
          values={formValues}
          onChange={(values) => setFormValues({ ...formValues, ...values })}
          projectId={projectId}
          projectData={project}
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
            onClick={handleNext}
            sx={{
              textTransform: 'none',
              bgcolor: '#3b82f6',
              '&:hover': { bgcolor: '#2563eb' },
            }}
          >
            Next: Upload Vendors
            <ArrowRight sx={{ ml: 1, fontSize: '1rem' }} />
          </Button>
        </Box>
      </Box>
    </Box>
  );
};

export default ProjectUploadRfpPage;
