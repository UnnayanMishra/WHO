/**
 * ProjectCreateWizard Component
 * Multi-step wizard for creating new projects
 */
import React, { useState } from 'react';
import { Box, Typography, CircularProgress } from '@mui/material';
import { Stepper, Button } from '@components/wrappers';
import { ProjectDetailsStep } from '../ProjectDetailsStep';
import { UploadRfpDocumentStep } from '../UploadRfpDocumentStep';
import { UploadVendorProposalStep } from '../UploadVendorProposalStep';
import { ProjectFormValues, UserRole } from '../../types/project.types';
import { useFetchProject } from '../../hooks/useProjects';
import { useAuthStore } from '@store/auth.store';
import * as Yup from 'yup';

/**
 * Props for ProjectCreateWizard component
 */
interface ProjectCreateWizardProps {
  /**
   * Handler for form submission
   * @param values - Form values
   * @param isFinalStep - Whether this is the final step (step 2)
   */
  onSubmit: (values: ProjectFormValues, isFinalStep?: boolean) => Promise<void> | void;
  /**
   * Handler for form cancellation
   */
  onCancel: () => void;
  /**
   * Whether the form is in loading state
   */
  loading?: boolean;
  /**
   * Whether project was successfully created (for step 0)
   */
  projectCreated?: boolean;
  /**
   * Created project ID (available after project is created)
   */
  projectId?: string;
  /**
   * Selected project ID to view/edit (when opened from Edit icon)
   */
  selectedProjectId?: string;
}

/**
 * Steps for the wizard
 */
const steps = ['1. Project Details', '2. Upload RFP Document', '3. Upload Vendor Proposal'];

/**
 * Initial form values
 */
const initialValues: ProjectFormValues = {
  projectName: '',
  description: '',
  dueDate: null,
  category_id: '',
  users: [],
  rfpDocuments: [],
  eligibilityCriteria: [],
  evaluationCriteria: [],
  vendors: [],
};

/**
 * Validation schema for step 1
 */
const step1Schema = Yup.object({
  projectName: Yup.string().required('Project Name is required'),
  description: Yup.string(),
  category_id: Yup.string().required('RFP category is required'),
  users: Yup.array()
    .of(
      Yup.object({
        email: Yup.string().email('Invalid email address').required('Email is required'),
        role: Yup.string()
          .oneOf(Object.values(UserRole), 'Invalid role')
          .required('Role is required'),
      })
    )
    .test('users-validation', 'If users are provided, they must be valid', function (users) {
      if (!users || users.length === 0) {
        return true; // Users are optional
      }
      // If users are provided, validate each one
      return users.every((user) => {
        if (!user.email || !user.role) return false;
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email);
      });
    }),
});

/**
 * ProjectCreateWizard Component
 * @param props - Component props
 * @returns JSX Element
 */
export const ProjectCreateWizard: React.FC<ProjectCreateWizardProps> = ({
  onSubmit,
  onCancel,
  loading = false,
  projectCreated = false,
  projectId,
  selectedProjectId,
}) => {
  // Get current user from auth store
  const { user } = useAuthStore();
  
  // Check if user is superadmin (handle both "superadmin" and "ADMIN" from API)
  // Handle both string and array formats for role
  const userRole = typeof user?.role === 'string' 
    ? user.role 
    : Array.isArray(user?.role) 
      ? user.role[0] 
      : Array.isArray(user?.roles) 
        ? user.roles[0] 
        : '';
  const isSuperAdmin = userRole?.toLowerCase() === 'superadmin' || userRole?.toUpperCase() === 'ADMIN';
  // Fetch project details if selectedProjectId is provided
  const { data: selectedProject, isLoading: isLoadingProject } = useFetchProject(selectedProjectId || null);

  // State for eligibility test button
  const [runEligibilityTestHandler, setRunEligibilityTestHandler] = useState<(() => Promise<void>) | null>(null);
  const [isRunningEligibilityTest, setIsRunningEligibilityTest] = useState(false);
  const [isEligibilityTestDisabled, setIsEligibilityTestDisabled] = useState(true);
  const [activeStep, setActiveStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [formValues, setFormValues] = useState<ProjectFormValues>(initialValues);
  const [step1Errors, setStep1Errors] = useState<any>({});
  const [formKey, setFormKey] = useState(0); // Key to force Formik re-initialization
  const isUpdatingFromApiRef = React.useRef(false); // Flag to prevent overwriting during API load

  // Update form values when project data is loaded
  React.useEffect(() => {
    if (selectedProject) {
      const apiProject = selectedProject as any;
      
      // Parse due_date correctly - handle both date-only and datetime strings
      let parsedDueDate: Date | null = null;
      if (apiProject.due_date) {
        // If it's just a date string like "2025-12-22", add time to make it a valid date
        const dateStr = apiProject.due_date;
        if (dateStr.includes('T')) {
          parsedDueDate = new Date(dateStr);
        } else {
          // Date-only string, create date at midnight UTC
          parsedDueDate = new Date(dateStr + 'T00:00:00');
        }
        // Validate the date
        if (isNaN(parsedDueDate.getTime())) {
          parsedDueDate = null;
        }
      } else if (apiProject.dueDate) {
        parsedDueDate = new Date(apiProject.dueDate);
        if (isNaN(parsedDueDate.getTime())) {
          parsedDueDate = null;
        }
      }
      
      const mappedValues: ProjectFormValues = {
        projectName: apiProject.name || apiProject.projectName || '',
        description: apiProject.description || '',
        dueDate: parsedDueDate,
        category_id: apiProject.category?.id || apiProject.category_id || '',
        users: (apiProject.members && Array.isArray(apiProject.members) && apiProject.members.length > 0)
          ? apiProject.members.map((member: any) => ({
              email: member.email || '',
              role: member.project_role === 'rfp_manager' || member.project_role === 'PROJECT_MANAGER'
                ? UserRole.RFP_MANAGER
                : UserRole.PANEL_MEMBER,
              user_id: member.user_id || member.id,
            }))
          : [],
        rfpDocuments: [],
        eligibilityCriteria: [],
        evaluationCriteria: [],
        vendors: [],
      };
      
      isUpdatingFromApiRef.current = true;
      setFormValues(mappedValues);
      setFormKey(prev => prev + 1); // Force Formik re-initialization
      // Reset flag after a short delay to allow Formik to initialize
      setTimeout(() => {
        isUpdatingFromApiRef.current = false;
      }, 100);
    } else if (!selectedProjectId) {
      // Reset to initial values if no project is selected (only when not in edit mode)
      setFormValues(initialValues);
      setFormKey(prev => prev + 1);
    }
  }, [selectedProject, selectedProjectId]);

  // Update local state when projectCreated prop changes
  React.useEffect(() => {
    if (projectCreated && activeStep === 0) {
      // Mark step 0 as completed
      setCompletedSteps((prev) => {
        if (!prev.includes(0)) {
          return [...prev, 0];
        }
        return prev;
      });
    }
  }, [projectCreated, activeStep]);

  /**
   * Validates step 1
   */
  const validateStep1 = async (): Promise<boolean> => {
    try {
      // Filter out empty users before validation (users are optional)
      const usersToValidate = (formValues.users || []).filter(
        (user) => user.email && user.email.trim() !== ''
      );

      const valuesToValidate = {
        ...formValues,
        users: usersToValidate.length > 0 ? usersToValidate : [],
      };

      await step1Schema.validate(valuesToValidate, { abortEarly: false });
      setStep1Errors({});
      return true;
    } catch (error: any) {
      const errors: any = {};
      if (error.inner) {
        error.inner.forEach((err: any) => {
          // Only set errors for non-user fields
          // Ignore user-related errors since users are optional
          if (err.path !== 'users' && !err.path.startsWith('users.')) {
            errors[err.path] = err.message;
          }
        });
      }
      setStep1Errors(errors);
      // Validation passes if there are no non-user errors
      return Object.keys(errors).length === 0;
    }
  };

  /**
   * Validates step 2
   */
  const validateStep2 = (): boolean => {
    return (formValues.rfpDocuments?.length || 0) > 0;
  };

  /**
   * Validates step 3
   */
  const validateStep3 = (): boolean => {
    return (formValues.vendors?.length || 0) > 0;
  };

  /**
   * Handles next step
   */
  const handleNext = async () => {
    let isValid = false;

    if (activeStep === 0) {
      isValid = await validateStep1();
    } else if (activeStep === 1) {
      isValid = validateStep2();
    } else if (activeStep === 2) {
      isValid = validateStep3();
    }

    if (isValid) {
      const newCompleted = [...completedSteps, activeStep];
      setCompletedSteps(newCompleted);
      setActiveStep((prevStep) => prevStep + 1);
    }
  };

  /**
   * Handles previous step
   */
  const handleBack = () => {
    setActiveStep((prevStep) => prevStep - 1);
  };

  /**
   * Handles form values change
   * Only updates if values actually changed to prevent unnecessary re-renders
   * Ignores updates while API data is being loaded
   */
  const handleValuesChange = React.useCallback((values: Partial<ProjectFormValues>) => {
    // Ignore updates while API data is being loaded to prevent overwriting
    if (isUpdatingFromApiRef.current) {
      return;
    }
    
    setFormValues((prev) => {
      // Check if values actually changed to prevent unnecessary updates
      const hasChanges = Object.keys(values).some((key) => {
        const typedKey = key as keyof ProjectFormValues;
        if (typedKey === 'users' && Array.isArray(values[typedKey]) && Array.isArray(prev[typedKey])) {
          // Deep compare for users array
          return JSON.stringify(values[typedKey]) !== JSON.stringify(prev[typedKey]);
        }
        return prev[typedKey] !== values[typedKey];
      });
      
      if (!hasChanges) {
        return prev; // No changes, return previous state
      }
      
      return { ...prev, ...values };
    });
  }, []);

  /**
   * Handles form submission
   */
  const handleSubmit = async () => {
    // If on step 0, only validate step 0 and submit
    if (activeStep === 0) {
      const step1Valid = await validateStep1();
      if (step1Valid) {
        // Filter out empty users before submitting
        const filteredUsers = (formValues.users || []).filter(
          (user) => user.email && user.email.trim() !== ''
        );

        try {
          // When editing, step 0 is NOT the final step - user should be able to proceed to step 2
          // Only step 2 (activeStep === 2) is the final step
          const isFinalStep = false; // Step 0 is never final, even when editing
          await onSubmit({
            ...formValues,
            users: filteredUsers,
          }, isFinalStep);
          // Project update successful - will be handled by projectCreated prop or state update
        } catch (error) {
          // Error is handled by parent component
        }
      }
      return;
    }

    // For other steps (step 2 - final step), validate all steps
    const step1Valid = await validateStep1();
    const step2Valid = validateStep2();
    const step3Valid = validateStep3();

    if (step1Valid && step2Valid && step3Valid) {
      // Filter out empty users before submitting
      const filteredUsers = (formValues.users || []).filter(
        (user) => user.email && user.email.trim() !== ''
      );

      // Pass isFinalStep=true for step 2
      await onSubmit({
        ...formValues,
        users: filteredUsers,
      }, activeStep === 2);
    }
  };

  /**
   * Checks if current step is valid
   */
  const isCurrentStepValid = (): boolean => {
    if (activeStep === 0) {
      // Users are optional, but if provided, they must be valid
      // Filter out empty users (email is empty or just whitespace)
      const validUsers = (formValues.users || []).filter(
        (user) => user.email && user.email.trim() !== ''
      );

      // If no users provided, that's fine (optional)
      // If users provided, they must be valid
      const hasValidUsers =
        validUsers.length === 0 ||
        validUsers.every((user) => {
          if (!user.email || !user.role) return false;
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email);
        });

      // Filter step1Errors to only check non-user errors
      const nonUserErrors = Object.keys(step1Errors).filter((key) => !key.startsWith('users'));

      return (
        !!formValues.projectName &&
        !!formValues.category_id &&
        hasValidUsers &&
        nonUserErrors.length === 0
      );
    } else if (activeStep === 1) {
      return validateStep2();
    } else if (activeStep === 2) {
      return validateStep3();
    }
    return false;
  };

  /**
   * Checks if all steps are complete
   */
  const isAllStepsComplete = (): boolean => {
    return completedSteps.length === 3 && isCurrentStepValid();
  };

  /**
   * Renders step content
   */
  const renderStepContent = () => {
    switch (activeStep) {
      case 0:
        return (
          <ProjectDetailsStep
            key={formKey} // Force re-initialization when form values are loaded from API
            values={formValues}
            onChange={handleValuesChange}
            errors={step1Errors}
            isSuperAdmin={isSuperAdmin}
          />
        );
      case 1:
        return <UploadRfpDocumentStep values={formValues} onChange={handleValuesChange} projectId={selectedProjectId || projectId} />;
      case 2:
        return (
          <UploadVendorProposalStep
            values={formValues}
            onChange={handleValuesChange}
            projectId={selectedProjectId || projectId}
            onRunEligibilityTestReady={(handler, isRunning, isDisabled) => {
              setRunEligibilityTestHandler(() => handler);
              setIsRunningEligibilityTest(isRunning);
              setIsEligibilityTestDisabled(isDisabled);
            }}
          />
        );
      default:
        return null;
    }
  };

  return (
    <Box
      sx={{
        width: '100%',
        maxWidth: 1400,
        mx: 'auto',
        background: '#ffffff',
        borderRadius: '24px',
        boxShadow: '0 24px 64px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(0, 0, 0, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        maxHeight: '90vh',
        overflow: 'hidden',
      }}
    >
      {/* Premium Header with Gradient Background */}
      <Box
        sx={{
          position: 'relative',
          p: 5,
          pb: 4,
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23ffffff\' fill-opacity=\'0.05\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")',
            opacity: 0.4,
          },
        }}
      >
        <Box sx={{ position: 'relative', zIndex: 1 }}>
          <Typography
            variant="h3"
            sx={{
              mb: selectedProjectId ? 4 : 0,
              fontWeight: 800,
              color: 'white',
              letterSpacing: '-0.03em',
              textAlign: 'center',
              textShadow: '0 2px 12px rgba(0, 0, 0, 0.15)',
            }}
          >
            {selectedProjectId ? 'Edit Project' : 'Create New Project'}
          </Typography>

          {selectedProjectId && (
            <Stepper
              steps={steps}
              activeStep={activeStep}
              completedSteps={completedSteps}
              sx={{
                '& .MuiStepLabel-label': {
                  color: 'rgba(255, 255, 255, 0.9)',
                  fontWeight: 600,
                  fontSize: '0.95rem',
                  textShadow: '0 1px 2px rgba(0, 0, 0, 0.1)',
                  '&.Mui-active': {
                    color: 'white',
                    fontWeight: 700,
                  },
                  '&.Mui-completed': {
                    color: 'white',
                  },
                },
                '& .MuiStepIcon-root': {
                  color: 'rgba(255, 255, 255, 0.3)',
                  fontSize: '2rem',
                  filter: 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.1))',
                  '&.Mui-active': {
                    color: 'white',
                    fontSize: '2.2rem',
                  },
                  '&.Mui-completed': {
                    color: 'rgba(255, 255, 255, 0.95)',
                  },
                },
                '& .MuiStepConnector-line': {
                  borderColor: 'rgba(255, 255, 255, 0.3)',
                  borderWidth: 2,
                },
              }}
            />
          )}
        </Box>
      </Box>

      {/* Premium Content Section */}
      <Box
        sx={{
          flex: 1,
          overflowY: 'auto',
          p: 5,
          bgcolor: '#fafbfc',
          backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(99, 102, 241, 0.03) 1px, transparent 0)',
          backgroundSize: '40px 40px',
          '&::-webkit-scrollbar': {
            width: '10px',
          },
          '&::-webkit-scrollbar-track': {
            background: 'transparent',
          },
          '&::-webkit-scrollbar-thumb': {
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            borderRadius: '10px',
            border: '2px solid #fafbfc',
            '&:hover': {
              background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
            },
          },
        }}
      >
        {isLoadingProject ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
            <CircularProgress
              sx={{
                color: '#667eea',
                '& .MuiCircularProgress-circle': {
                  strokeLinecap: 'round',
                }
              }}
              size={50}
              thickness={4}
            />
          </Box>
        ) : (
          <Box
            sx={{
              p: { xs: 4, sm: 5, md: 6 },
              bgcolor: 'white',
              borderRadius: '20px',
              boxShadow: '0 4px 24px rgba(0, 0, 0, 0.06), 0 0 0 1px rgba(0, 0, 0, 0.02)',
              border: '1px solid rgba(0, 0, 0, 0.04)',
            }}
          >
            {renderStepContent()}
          </Box>
        )}
      </Box>

      {/* Premium Footer with Actions */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 3,
          p: 5,
          pt: 4,
          borderTop: '1px solid rgba(0, 0, 0, 0.06)',
          bgcolor: '#fafbfc',
          borderRadius: '0 0 24px 24px',
        }}
      >
        <Button
          variant="outlined"
          onClick={onCancel}
          disabled={loading}
          type="button"
          sx={{
            minWidth: 140,
            px: 5,
            py: 1.75,
            borderRadius: '12px',
            borderColor: '#e0e7ff',
            borderWidth: 2,
            color: '#6366f1',
            fontWeight: 700,
            fontSize: '1rem',
            textTransform: 'none',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            '&:hover': {
              borderColor: '#a5b4fc',
              borderWidth: 2,
              bgcolor: '#f5f7ff',
              transform: 'translateY(-2px)',
              boxShadow: '0 8px 16px rgba(99, 102, 241, 0.15)',
            },
            '&:disabled': {
              borderColor: '#e2e8f0',
              color: '#cbd5e1',
            },
          }}
        >
          Cancel
        </Button>
        {!selectedProjectId && activeStep === 0 ? (
          // Create project mode - show Create Project button only
          <Button
            variant="contained"
            onClick={handleSubmit}
            disabled={!isCurrentStepValid() || loading}
            loading={loading}
            sx={{
              minWidth: 180,
              px: 6,
              py: 1.75,
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              color: 'white',
              fontWeight: 700,
              fontSize: '1rem',
              textTransform: 'none',
              boxShadow: '0 8px 24px rgba(102, 126, 234, 0.4)',
              transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
              '&:hover': {
                background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
                boxShadow: '0 12px 32px rgba(102, 126, 234, 0.5)',
                transform: 'translateY(-3px)',
              },
              '&:disabled': {
                background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)',
                color: 'white',
                boxShadow: 'none',
              },
            }}
          >
            Create Project
          </Button>
        ) : (
          // Edit mode or other steps - show original button logic
          <>
            {activeStep > 0 && (
              <Button
                variant="outlined"
                onClick={handleBack}
                disabled={loading}
                type="button"
                sx={{
                  minWidth: 100,
                  px: 4,
                  py: 1.5,
                  borderRadius: '12px',
                  borderColor: '#e0e7ff',
                  borderWidth: 2,
                  color: '#6366f1',
                  fontWeight: 700,
                  fontSize: '1rem',
                  textTransform: 'none',
                  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    borderColor: '#a5b4fc',
                    borderWidth: 2,
                    bgcolor: '#f5f7ff',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 8px 16px rgba(99, 102, 241, 0.15)',
                  },
                  '&:disabled': {
                    borderColor: '#e2e8f0',
                    color: '#cbd5e1',
                  },
                }}
              >
                Back
              </Button>
            )}
            {activeStep === 2 && runEligibilityTestHandler && (
              <Button
                variant="contained"
                onClick={runEligibilityTestHandler}
                disabled={isRunningEligibilityTest || isEligibilityTestDisabled || loading}
                sx={{
                  minWidth: 240,
                  px: 6,
                  py: 1.75,
                  borderRadius: '12px',
                  background: isRunningEligibilityTest || isEligibilityTestDisabled
                    ? 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)'
                    : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: 'white',
                  fontWeight: 700,
                  fontSize: '1rem',
                  textTransform: 'none',
                  boxShadow: '0 8px 24px rgba(16, 185, 129, 0.4)',
                  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    background: isRunningEligibilityTest || isEligibilityTestDisabled
                      ? 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)'
                      : 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                    boxShadow: '0 12px 32px rgba(16, 185, 129, 0.5)',
                    transform: 'translateY(-3px)',
                  },
                  '&:disabled': {
                    background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)',
                    color: 'white',
                    boxShadow: 'none',
                  },
                }}
              >
                {isRunningEligibilityTest ? 'Running Eligibility Test...' : 'Run Eligibility Test'}
              </Button>
            )}
            {activeStep === 0 && isCurrentStepValid() && !projectCreated ? (
              isSuperAdmin ? (
                <>
                  <Button
                    variant="contained"
                    onClick={handleSubmit}
                    disabled={!isCurrentStepValid() || loading}
                    loading={loading}
                    sx={{
                      minWidth: 180,
                      px: 6,
                      py: 1.75,
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                      color: 'white',
                      fontWeight: 700,
                      fontSize: '1rem',
                      textTransform: 'none',
                      boxShadow: '0 8px 24px rgba(102, 126, 234, 0.4)',
                      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                      '&:hover': {
                        background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
                        boxShadow: '0 12px 32px rgba(102, 126, 234, 0.5)',
                        transform: 'translateY(-3px)',
                      },
                      '&:disabled': {
                        background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)',
                        color: 'white',
                        boxShadow: 'none',
                      },
                    }}
                  >
                    Update
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={handleNext}
                    disabled={!isCurrentStepValid() || loading}
                    sx={{
                      minWidth: 140,
                      px: 5,
                      py: 1.75,
                      borderRadius: '12px',
                      borderColor: '#e0e7ff',
                      borderWidth: 2,
                      color: '#6366f1',
                      fontWeight: 700,
                      fontSize: '1rem',
                      textTransform: 'none',
                      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                      '&:hover': {
                        borderColor: '#a5b4fc',
                        borderWidth: 2,
                        bgcolor: '#f5f7ff',
                        transform: 'translateY(-2px)',
                        boxShadow: '0 8px 16px rgba(99, 102, 241, 0.15)',
                      },
                      '&:disabled': {
                        borderColor: '#e2e8f0',
                        color: '#cbd5e1',
                      },
                    }}
                  >
                    Next
                  </Button>
                </>
              ) : (
                <Button
                  variant="contained"
                  onClick={handleNext}
                  disabled={!isCurrentStepValid() || loading}
                  sx={{
                    minWidth: 180,
                    px: 6,
                    py: 1.75,
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    color: 'white',
                    fontWeight: 700,
                    fontSize: '1rem',
                    textTransform: 'none',
                    boxShadow: '0 8px 24px rgba(102, 126, 234, 0.4)',
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
                      boxShadow: '0 12px 32px rgba(102, 126, 234, 0.5)',
                      transform: 'translateY(-3px)',
                    },
                    '&:disabled': {
                      background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)',
                      color: 'white',
                      boxShadow: 'none',
                    },
                  }}
                >
                  Next
                </Button>
              )
            ) : activeStep === 0 && projectCreated ? (
              isSuperAdmin ? (
                <>
                  <Button
                    variant="contained"
                    onClick={handleSubmit}
                    disabled={!isCurrentStepValid() || loading}
                    loading={loading}
                    sx={{
                      minWidth: 180,
                      px: 6,
                      py: 1.75,
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                      color: 'white',
                      fontWeight: 700,
                      fontSize: '1rem',
                      textTransform: 'none',
                      boxShadow: '0 8px 24px rgba(102, 126, 234, 0.4)',
                      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                      '&:hover': {
                        background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
                        boxShadow: '0 12px 32px rgba(102, 126, 234, 0.5)',
                        transform: 'translateY(-3px)',
                      },
                      '&:disabled': {
                        background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)',
                        color: 'white',
                        boxShadow: 'none',
                      },
                    }}
                  >
                    Update
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={handleNext}
                    disabled={loading}
                    sx={{
                      minWidth: 140,
                      px: 5,
                      py: 1.75,
                      borderRadius: '12px',
                      borderColor: '#e0e7ff',
                      borderWidth: 2,
                      color: '#6366f1',
                      fontWeight: 700,
                      fontSize: '1rem',
                      textTransform: 'none',
                      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                      '&:hover': {
                        borderColor: '#a5b4fc',
                        borderWidth: 2,
                        bgcolor: '#f5f7ff',
                        transform: 'translateY(-2px)',
                        boxShadow: '0 8px 16px rgba(99, 102, 241, 0.15)',
                      },
                      '&:disabled': {
                        borderColor: '#e2e8f0',
                        color: '#cbd5e1',
                      },
                    }}
                  >
                    Next
                  </Button>
                </>
              ) : (
                <Button
                  variant="contained"
                  onClick={handleNext}
                  disabled={loading}
                  sx={{
                    minWidth: 180,
                    px: 6,
                    py: 1.75,
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    color: 'white',
                    fontWeight: 700,
                    fontSize: '1rem',
                    textTransform: 'none',
                    boxShadow: '0 8px 24px rgba(102, 126, 234, 0.4)',
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
                      boxShadow: '0 12px 32px rgba(102, 126, 234, 0.5)',
                      transform: 'translateY(-3px)',
                    },
                    '&:disabled': {
                      background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)',
                      color: 'white',
                      boxShadow: 'none',
                    },
                  }}
                >
                  Next
                </Button>
              )
            ) : activeStep < steps.length - 1 ? (
              <Button
                variant="contained"
                onClick={handleNext}
                disabled={!isCurrentStepValid() || loading}
                sx={{
                  minWidth: 180,
                  px: 6,
                  py: 1.75,
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  color: 'white',
                  fontWeight: 700,
                  fontSize: '1rem',
                  textTransform: 'none',
                  boxShadow: '0 8px 24px rgba(102, 126, 234, 0.4)',
                  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
                    boxShadow: '0 12px 32px rgba(102, 126, 234, 0.5)',
                    transform: 'translateY(-3px)',
                  },
                  '&:disabled': {
                    background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)',
                    color: 'white',
                    boxShadow: 'none',
                  },
                }}
              >
                Next
              </Button>
            ) : (
              isSuperAdmin ? (
                <Button
                  variant="contained"
                  onClick={handleSubmit}
                  disabled={!isAllStepsComplete() || loading}
                  loading={loading}
                  sx={{
                    minWidth: 180,
                    px: 6,
                    py: 1.75,
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    color: 'white',
                    fontWeight: 700,
                    fontSize: '1rem',
                    textTransform: 'none',
                    boxShadow: '0 8px 24px rgba(102, 126, 234, 0.4)',
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
                      boxShadow: '0 12px 32px rgba(102, 126, 234, 0.5)',
                      transform: 'translateY(-3px)',
                    },
                    '&:disabled': {
                      background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)',
                      color: 'white',
                      boxShadow: 'none',
                    },
                  }}
                >
                  Next
                </Button>
              ) : (
                <Button
                  variant="contained"
                  onClick={handleNext}
                  disabled={!isCurrentStepValid() || loading}
                  sx={{
                    minWidth: 180,
                    px: 6,
                    py: 1.75,
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    color: 'white',
                    fontWeight: 700,
                    fontSize: '1rem',
                    textTransform: 'none',
                    boxShadow: '0 8px 24px rgba(102, 126, 234, 0.4)',
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
                      boxShadow: '0 12px 32px rgba(102, 126, 234, 0.5)',
                      transform: 'translateY(-3px)',
                    },
                    '&:disabled': {
                      background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 100%)',
                      color: 'white',
                      boxShadow: 'none',
                    },
                  }}
                >
                  Next
                </Button>
              )
            )}
          </>
        )}
      </Box>
    </Box>
  );
};

export default ProjectCreateWizard;
