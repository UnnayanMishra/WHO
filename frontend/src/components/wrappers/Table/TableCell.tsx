/**
 * Custom TableCell wrapper component
 * Wraps Material-UI TableCell for consistency
 */
import React from 'react';
import { TableCell as MuiTableCell, TableCellProps as MuiTableCellProps } from '@mui/material';

/**
 * Enterprise table cell component
 * @param props - TableCell properties
 * @returns JSX Element
 */
export const TableCell: React.FC<MuiTableCellProps> = ({ ...rest }) => {
    return <MuiTableCell {...rest} />;
};

export default TableCell;


