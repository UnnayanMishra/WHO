/**
 * Custom Stepper wrapper component
 * Wraps Material-UI Stepper with step completion indicators
 */
import React from 'react';
import {
  Stepper as MuiStepper,
  Step,
  StepLabel,
  StepButton,
  Box,
} from '@mui/material';
import { CheckCircle } from '@mui/icons-material';
import { CustomStepperProps } from './Stepper.types';

/**
 * Enterprise stepper component with completion indicators
 * @param props - Stepper properties
 * @returns JSX Element
 */
export const Stepper: React.FC<CustomStepperProps> = ({
  steps,
  activeStep,
  completedSteps = [],
  ...rest
}) => {
  return (
    <MuiStepper activeStep={activeStep} {...rest}>
      {steps.map((label, index) => {
        const isCompleted = completedSteps.includes(index);
        const isActive = index === activeStep;

        return (
          <Step key={label} completed={isCompleted}>
            <StepButton>
              <StepLabel
                StepIconComponent={() => (
                  <Box
                    sx={{
                      width: 32,
                      height: 32,
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: isActive ? '2px solid' : '2px solid',
                      borderColor: isCompleted
                        ? 'success.main'
                        : isActive
                        ? 'primary.main'
                        : 'grey.300',
                      bgcolor: isCompleted
                        ? 'success.main'
                        : isActive
                        ? 'transparent'
                        : 'transparent',
                      color: isCompleted
                        ? 'white'
                        : isActive
                        ? 'primary.main'
                        : 'grey.500',
                    }}
                  >
                    {isCompleted ? (
                      <CheckCircle sx={{ fontSize: 20 }} />
                    ) : (
                      <Box
                        component="span"
                        sx={{
                          fontSize: '0.875rem',
                          fontWeight: isActive ? 600 : 400,
                        }}
                      >
                        {index + 1}
                      </Box>
                    )}
                  </Box>
                )}
              >
                {label}
              </StepLabel>
            </StepButton>
          </Step>
        );
      })}
    </MuiStepper>
  );
};

export default Stepper;

