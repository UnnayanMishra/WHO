/**
 * Custom TableRow wrapper component
 * Wraps Material-UI TableRow for consistency
 */
import React from 'react';
import { TableRow as MuiTableRow, TableRowProps as MuiTableRowProps } from '@mui/material';

/**
 * Enterprise table row component
 * @param props - TableRow properties
 * @returns JSX Element
 */
export const TableRow: React.FC<MuiTableRowProps> = ({ ...rest }) => {
    return <MuiTableRow {...rest} />;
};

export default TableRow;


