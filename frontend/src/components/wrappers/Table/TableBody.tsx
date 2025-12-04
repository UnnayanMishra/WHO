/**
 * Custom TableBody wrapper component
 * Wraps Material-UI TableBody for consistency
 */
import React from 'react';
import { TableBody as MuiTableBody, TableBodyProps as MuiTableBodyProps } from '@mui/material';

/**
 * Enterprise table body component
 * @param props - TableBody properties
 * @returns JSX Element
 */
export const TableBody: React.FC<MuiTableBodyProps> = ({ ...rest }) => {
    return <MuiTableBody {...rest} />;
};

export default TableBody;


