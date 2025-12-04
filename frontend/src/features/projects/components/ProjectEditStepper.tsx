/**
 * Project Edit Stepper Component
 * Matches the RFPWizardStepper design from rfp-wizard exactly
 */
import React from 'react';
import { Box, Typography } from '@mui/material';
import {
  Description as UploadIcon,
  Assessment as ExtractIcon,
  People as VendorsIcon,
} from '@mui/icons-material';

interface Step {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
}

interface ProjectEditStepperProps {
  currentStep: number; // 1-3
}

export const ProjectEditStepper: React.FC<ProjectEditStepperProps> = ({ currentStep }) => {
  const steps: Step[] = [
    {
      id: 'details',
      label: 'Upload RFP',
      description: 'Upload Documents',
      icon: <UploadIcon sx={{ fontSize: '1.5rem' }} />,
    },
    {
      id: 'upload-rfp',
      label: 'Extract Criteria',
      description: 'AI Criteria',
      icon: <ExtractIcon sx={{ fontSize: '1.5rem' }} />,
    },
    {
      id: 'upload-vendors',
      label: 'Upload Vendors',
      description: 'Proposals',
      icon: <VendorsIcon sx={{ fontSize: '1.5rem' }} />,
    },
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
          circle: '#3b82f6',
          line: '#3b82f6',
          text: '#3b82f6',
          desc: '#60a5fa',
          iconColor: '#ffffff',
        };
      case 'current':
        return {
          circle: '#3b82f6',
          line: '#d1d5db',
          text: '#3b82f6',
          desc: '#3b82f6',
          iconColor: '#ffffff',
        };
      default: // pending
        return {
          circle: '#e5e7eb',
          line: '#d1d5db',
          text: '#9ca3af',
          desc: '#d1d5db',
          iconColor: '#9ca3af',
        };
    }
  };

  return (
    <Box
      sx={{
        bgcolor: '#f3f4f6',
        borderRadius: '12px',
        p: 4,
        mb: 4,
      }}
    >
      {/* Header */}
      <Box sx={{ textAlign: 'center', mb: 4 }}>
        <Typography
          sx={{
            fontSize: '1.5rem',
            fontWeight: 700,
            color: '#1f2937',
            letterSpacing: '0.025em',
          }}
        >
          FRAMEWORK EVALUATION
        </Typography>
        <Typography sx={{ fontSize: '0.875rem', color: '#6b7280', mt: 0.5 }}>
          Step {currentStep} of {steps.length}
        </Typography>
      </Box>

      {/* Stepper */}
      <Box sx={{ position: 'relative' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {steps.map((step, index) => {
            const status = getStepStatus(index);
            const styles = getStepStyles(status);
            const isLast = index === steps.length - 1;

            return (
              <Box key={step.id} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative' }}>
                {/* Connection Line */}
                {!isLast && (
                  <Box
                    sx={{
                      position: 'absolute',
                      top: '30px',
                      left: 'calc(50% + 30px)',
                      right: 'calc(-50% + 30px)',
                      height: '2px',
                      bgcolor: styles.line,
                      zIndex: 0,
                    }}
                  />
                )}

                {/* Step Circle with Icon */}
                <Box
                  sx={{
                    position: 'relative',
                    zIndex: 10,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    bgcolor: styles.circle,
                    transition: 'all 0.3s',
                    color: styles.iconColor,
                  }}
                >
                  {step.icon}
                </Box>

                {/* Step Label */}
                <Box sx={{ mt: 2, textAlign: 'center' }}>
                  <Typography
                    sx={{
                      fontSize: '0.875rem',
                      fontWeight: status === 'current' ? 600 : 500,
                      color: styles.text,
                      transition: 'all 0.3s',
                    }}
                  >
                    {step.label}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: '0.75rem',
                      color: styles.desc,
                      mt: 0.25,
                    }}
                  >
                    {step.description}
                  </Typography>
                </Box>

                {/* Current Step Animated Dots */}
                {status === 'current' && (
                  <Box sx={{ mt: 1.5, display: 'flex', gap: 0.5 }}>
                    <Box
                      sx={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        bgcolor: '#3b82f6',
                        animation: 'pulse 1.5s infinite',
                        '@keyframes pulse': {
                          '0%, 100%': { opacity: 1 },
                          '50%': { opacity: 0.5 },
                        },
                      }}
                    />
                    <Box
                      sx={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        bgcolor: '#60a5fa',
                        animation: 'pulse 1.5s 0.15s infinite',
                        '@keyframes pulse': {
                          '0%, 100%': { opacity: 1 },
                          '50%': { opacity: 0.5 },
                        },
                      }}
                    />
                    <Box
                      sx={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        bgcolor: '#93c5fd',
                        animation: 'pulse 1.5s 0.3s infinite',
                        '@keyframes pulse': {
                          '0%, 100%': { opacity: 1 },
                          '50%': { opacity: 0.5 },
                        },
                      }}
                    />
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      </Box>

      {/* Current Step Indicator Pill */}
      <Box sx={{ mt: 4, textAlign: 'center' }}>
        <Box
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 1,
            px: 3,
            py: 1,
            bgcolor: 'white',
            borderRadius: '9999px',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
          }}
        >
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#3b82f6' }} />
          <Typography sx={{ fontSize: '0.875rem', fontWeight: 500, color: '#1f2937' }}>
            {steps[currentStep - 1]?.label}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};

export default ProjectEditStepper;
