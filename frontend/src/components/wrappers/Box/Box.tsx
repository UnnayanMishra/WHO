/**
 * Custom Box wrapper component
 * Wraps Material-UI Box for consistency
 */
import React from 'react';
import { Box as MuiBox } from '@mui/material';
import { CustomBoxProps } from './Box.types';

/**
 * Enterprise box component
 * @param props - Box properties
 * @returns JSX Element
 */
export const Box: React.FC<CustomBoxProps> = ({ ...rest }) => {
    return <MuiBox {...rest} />;
};

export default Box;


