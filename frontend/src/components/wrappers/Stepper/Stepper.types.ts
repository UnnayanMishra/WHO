/**
 * Type definitions for custom Stepper wrapper component
 */
import { StepperProps as MuiStepperProps } from '@mui/material/Stepper';

export interface CustomStepperProps extends Omit<MuiStepperProps, 'children'> {
  /**
   * Array of step labels
   */
  steps: string[];
  /**
   * Current active step (0-indexed)
   */
  activeStep: number;
  /**
   * Array of completed steps (0-indexed)
   */
  completedSteps?: number[];
}

