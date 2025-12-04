/**
 * Custom Table base wrapper component
 * Wraps Material-UI Table for consistency
 */
import React from 'react';
import { Table as MuiTable, TableProps as MuiTableProps } from '@mui/material';

/**
 * Enterprise table base component
 * @param props - Table properties
 * @returns JSX Element
 */
export const TableBase: React.FC<MuiTableProps> = ({ ...rest }) => {
    return <MuiTable {...rest} />;
};

export default TableBase;


