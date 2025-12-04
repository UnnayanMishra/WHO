/**
 * Custom TableContainer wrapper component
 * Wraps Material-UI TableContainer for consistency
 */
import React from 'react';
import { TableContainer as MuiTableContainer, TableContainerProps as MuiTableContainerProps } from '@mui/material';

/**
 * Enterprise table container component
 * @param props - TableContainer properties
 * @returns JSX Element
 */
export const TableContainer: React.FC<MuiTableContainerProps> = ({ ...rest }) => {
    return <MuiTableContainer {...rest} />;
};

export default TableContainer;


