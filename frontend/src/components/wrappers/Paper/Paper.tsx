/**
 * Custom Paper wrapper component
 * Wraps Material-UI Paper for consistency
 */
import React from 'react';
import { Paper as MuiPaper } from '@mui/material';
import { CustomPaperProps } from './Paper.types';

/**
 * Enterprise paper component
 * @param props - Paper properties
 * @returns JSX Element
 */
export const Paper: React.FC<CustomPaperProps> = ({ ...rest }) => {
    return <MuiPaper {...rest} />;
};

export default Paper;


