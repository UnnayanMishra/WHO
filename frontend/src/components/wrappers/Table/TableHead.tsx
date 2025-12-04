/**
 * Custom TableHead wrapper component
 * Wraps Material-UI TableHead for consistency
 */
import React from 'react';
import { TableHead as MuiTableHead, TableHeadProps as MuiTableHeadProps } from '@mui/material';

/**
 * Enterprise table head component
 * @param props - TableHead properties
 * @returns JSX Element
 */
export const TableHead: React.FC<MuiTableHeadProps> = ({ ...rest }) => {
    return <MuiTableHead {...rest} />;
};

export default TableHead;


