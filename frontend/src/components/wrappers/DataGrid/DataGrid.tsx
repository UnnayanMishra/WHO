/**
 * DataGrid wrapper component
 * Server-side pagination with sorting support
 */
import React, { useState, useEffect } from 'react';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TablePagination,
    TableSortLabel,
    Paper,
    Box,
    Typography,
    Skeleton,
    LinearProgress,
    useTheme,
} from '@mui/material';
import { DataGridProps, SortState } from './DataGrid.types';

/**
 * DataGrid component for server-side pagination
 * @param props - DataGrid properties
 * @returns JSX Element
 */
export function DataGrid<T extends Record<string, any>>({
    columns,
    rows,
    loading = false,
    pagination,
    onPaginationChange,
    onSortChange,
    onRowClick,
    rowsPerPageOptions = [10, 25, 50, 100],
    emptyMessage = 'No data available',
    sx,
}: DataGridProps<T>) {
    const theme = useTheme();
    const [sort, setSort] = useState<SortState | null>(null);

    const handleChangePage = (_event: unknown, newPage: number) => {
        onPaginationChange(newPage, pagination.pageSize);
    };

    const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
        const newPageSize = parseInt(event.target.value, 10);
        onPaginationChange(0, newPageSize);
    };

    const handleSort = (field: string) => {
        if (!onSortChange) return;

        const isAsc = sort?.field === field && sort?.direction === 'asc';
        const newSort: SortState = {
            field,
            direction: isAsc ? 'desc' : 'asc',
        };
        setSort(newSort);
        onSortChange(newSort);
    };

    const renderCell = (column: any, row: T, index?: number) => {
        const value = row[column.id as keyof T];
        return column.format ? column.format(value, row, index) : value;
    };

    // Calculate maximum valid page (0-indexed)
    const maxPage = Math.max(0, Math.ceil(pagination.totalRows / pagination.pageSize) - 1);
    // Clamp page to valid range to prevent MUI warnings
    const validPage = Math.max(0, Math.min(pagination.page, maxPage));

    // Reset page in parent if it's out of bounds (only when totalRows changes or pageSize changes)
    useEffect(() => {
        if (pagination.page > maxPage && maxPage >= 0) {
            onPaginationChange(maxPage, pagination.pageSize);
        }
    }, [pagination.totalRows, pagination.pageSize, maxPage, pagination.page, onPaginationChange]);

    return (
        <Paper
            sx={{
                width: '100%',
                overflow: 'hidden',
                backgroundColor: theme.palette.background.paper,
                boxShadow: 'none',
                borderRadius: 0,
                ...sx,
            }}
        >
            <TableContainer
                sx={{
                    maxHeight: 'calc(100vh - 300px)',
                    '&::-webkit-scrollbar': {
                        width: '8px',
                        height: '8px',
                    },
                    '&::-webkit-scrollbar-track': {
                        backgroundColor: theme.palette.mode === 'dark' 
                            ? 'rgba(255,255,255,0.05)' 
                            : 'rgba(0,0,0,0.05)',
                    },
                    '&::-webkit-scrollbar-thumb': {
                        backgroundColor: theme.palette.mode === 'dark' 
                            ? 'rgba(255,255,255,0.2)' 
                            : 'rgba(0,0,0,0.2)',
                        borderRadius: '4px',
                        '&:hover': {
                            backgroundColor: theme.palette.mode === 'dark' 
                                ? 'rgba(255,255,255,0.3)' 
                                : 'rgba(0,0,0,0.3)',
                        },
                    },
                }}
            >
                {loading && (
                    <LinearProgress
                        sx={{
                            height: 3,
                            '& .MuiLinearProgress-bar': {
                                borderRadius: '0 0 4px 4px',
                            },
                        }}
                    />
                )}
                <Table stickyHeader sx={{ minWidth: 650 }}>
                    <TableHead>
                        <TableRow>
                            {columns.map((column) => (
                                <TableCell
                                    key={String(column.id)}
                                    align={column.align || 'left'}
                                    sx={{
                                        minWidth: column.minWidth,
                                        maxWidth: column.maxWidth,
                                        backgroundColor: theme.palette.background.paper,
                                        fontWeight: 600,
                                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                                        color: theme.palette.text.primary,
                                        borderBottom: '1px solid',
                                        borderBottomColor: theme.palette.divider,
                                        py: { xs: 2, sm: 3 },
                                        px: { xs: 1.5, sm: 2, md: 4 },
                                        verticalAlign: 'middle',
                                        whiteSpace: 'nowrap',
                                        '& .MuiTableSortLabel-root': {
                                            fontWeight: 600,
                                            color: theme.palette.text.primary,
                                            whiteSpace: 'nowrap',
                                            '&:hover': {
                                                color: theme.palette.text.primary,
                                            },
                                            '&.Mui-active': {
                                                color: theme.palette.primary.main,
                                                '& .MuiTableSortLabel-icon': {
                                                    color: theme.palette.primary.main,
                                                },
                                            },
                                        },
                                    }}
                                >
                                    {column.sortable && onSortChange ? (
                                        <TableSortLabel
                                            active={sort?.field === column.id}
                                            direction={sort?.field === column.id ? sort.direction : 'asc'}
                                            onClick={() => handleSort(String(column.id))}
                                        >
                                            {column.label}
                                        </TableSortLabel>
                                    ) : (
                                        <Typography variant="subtitle2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                                            {column.label}
                                        </Typography>
                                    )}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {loading ? (
                            // Loading skeleton
                            Array.from({ length: pagination.pageSize }).map((_, index) => (
                                <TableRow key={index}>
                                    {columns.map((column) => (
                                        <TableCell
                                            key={String(column.id)}
                                            sx={{
                                                py: { xs: 1.5, sm: 2 },
                                                px: { xs: 1.5, sm: 2, md: 4 },
                                            }}
                                        >
                                            <Skeleton variant="text" width="80%" />
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : rows.length === 0 ? (
                            // Empty state
                            <TableRow>
                                <TableCell colSpan={columns.length} align="center" sx={{ py: 6 }}>
                                    <Box>
                                        <Typography variant="body1" color="text.secondary" sx={{ fontSize: '1rem' }}>
                                            {emptyMessage}
                                        </Typography>
                                    </Box>
                                </TableCell>
                            </TableRow>
                        ) : (
                            // Data rows
                            rows.map((row, index) => (
                                <TableRow
                                    key={index}
                                    hover
                                    onClick={() => onRowClick?.(row)}
                                    sx={{
                                        cursor: onRowClick ? 'pointer' : 'default',
                                        transition: 'background-color 0.15s ease',
                                        '&:hover': {
                                            backgroundColor: theme.palette.mode === 'dark' 
                                                ? theme.palette.action.hover 
                                                : theme.palette.grey[50],
                                        },
                                        borderBottom: '1px solid',
                                        borderBottomColor: theme.palette.divider,
                                    }}
                                >
                                    {columns.map((column) => (
                                        <TableCell
                                            key={String(column.id)}
                                            align={column.align || 'left'}
                                            sx={{
                                                py: { xs: 1.5, sm: 2 },
                                                px: { xs: 1.5, sm: 2, md: 4 },
                                                fontSize: { xs: '0.75rem', sm: '0.875rem' },
                                                color: theme.palette.text.primary,
                                                verticalAlign: 'middle',
                                            }}
                                        >
                                            {renderCell(column, row, index)}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
            <TablePagination
                rowsPerPageOptions={rowsPerPageOptions}
                component="div"
                count={pagination.totalRows}
                rowsPerPage={pagination.pageSize}
                page={validPage}
                onPageChange={handleChangePage}
                onRowsPerPageChange={handleChangeRowsPerPage}
                size="small"
                labelRowsPerPage="Rows:"
                sx={{
                    borderTop: '1px solid',
                    borderTopColor: theme.palette.divider,
                    '& .MuiTablePagination-toolbar': {
                        px: { xs: 1, sm: 2 },
                        py: { xs: 0.5, sm: 1 },
                        justifyContent: 'flex-end',
                        flexWrap: 'wrap',
                        gap: { xs: 1, sm: 0 },
                    },
                    '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows': {
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        fontWeight: 400,
                        color: theme.palette.text.secondary,
                        m: { xs: 0, sm: '0 16px' },
                    },
                    '& .MuiTablePagination-select': {
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        color: theme.palette.text.primary,
                    },
                    '& .MuiIconButton-root': {
                        color: theme.palette.text.secondary,
                        padding: { xs: '4px', sm: '8px' },
                        '&:hover': {
                            backgroundColor: theme.palette.action.hover,
                        },
                        '&.Mui-disabled': {
                            color: theme.palette.action.disabled,
                        },
                    },
                }}
            />
        </Paper>
    );
}

export default DataGrid;
