/**
 * Users table component
 * Displays a sortable, paginated list of users with Edit and Delete actions
 */
import React from 'react';
import {
    Box,
    Typography,
    Switch,
    IconButton,
    Tooltip,
} from '@mui/material';
import {
    Edit as EditIcon,
    Delete as DeleteIcon,
    UnfoldMore as UnfoldMoreIcon,
} from '@mui/icons-material';
import { useTranslation } from 'react-i18next';
import { User } from '../types/user.types';

interface UserTableProps {
    rows: User[];
    totalCount: number;
    page: number;
    pageSize: number;
    loading: boolean;
    onPageChange: (page: number, pageSize: number) => void;
    onSortChange: (field: 'firstName' | 'lastName' | 'role') => void;
    onEdit: (user: User) => void;
    onStatusChange: (user: User, newStatus: 'Active' | 'Inactive') => void;
    onDelete?: (user: User) => void;
}

/**
 * Renders the Users table using custom table design
 * @param props - Component props
 * @returns JSX Element
 */
export const UserTable: React.FC<UserTableProps> = ({
    rows,
    totalCount,
    page,
    pageSize,
    loading,
    onPageChange,
    onSortChange,
    onEdit,
    onStatusChange,
    onDelete,
}) => {
    const { t } = useTranslation('common');

    // Calculate pagination based on server-side data
    const totalPages = Math.ceil(totalCount / pageSize);
    const startIndex = (page - 1) * pageSize + 1; // API is 1-indexed
    const endIndex = Math.min(page * pageSize, totalCount);

    const handlePreviousPage = () => {
        if (page > 1) {
            onPageChange(page - 1, pageSize);
        }
    };

    const handleNextPage = () => {
        if (page < totalPages) {
            onPageChange(page + 1, pageSize);
        }
    };

    const handlePageClick = (pageNum: number) => {
        if (pageNum !== page) {
            onPageChange(pageNum, pageSize);
        }
    };

    // Generate page numbers to display (show current page and 2 pages around it)
    const getPageNumbers = () => {
        const pages: number[] = [];
        const maxPagesToShow = 3;

        let startPage = Math.max(1, page - 1);
        let endPage = Math.min(totalPages, startPage + maxPagesToShow - 1);

        // Adjust start if we're near the end
        if (endPage - startPage < maxPagesToShow - 1) {
            startPage = Math.max(1, endPage - maxPagesToShow + 1);
        }

        for (let i = startPage; i <= endPage; i++) {
            pages.push(i);
        }

        return pages;
    };

    return (
        <Box>
            {/* Container with border */}
            <Box
                sx={{
                    border: '1px solid #000000',
                    borderRadius: '12px',
                    bgcolor: 'white',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    height: '750px',
                }}
            >
                {/* Table Header */}
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: '2fr 2fr 2.5fr 1.5fr 2fr 120px',
                        gap: 2,
                        px: 3,
                        py: 2,
                        borderBottom: '1px solid #E5E7EB',
                        bgcolor: '#F3F4F6',
                        flexShrink: 0,
                    }}
                >
                    <Box
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.5,
                            cursor: 'pointer',
                            userSelect: 'none',
                        }}
                        onClick={() => onSortChange('firstName')}
                    >
                        <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                            {t('users.table.firstName')}
                        </Typography>
                        <UnfoldMoreIcon sx={{ fontSize: '1.2rem', color: '#9CA3AF', ml: 0.5 }} />
                    </Box>
                    <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                        {t('users.table.lastName')}
                    </Typography>
                    <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                        {t('users.table.email')}
                    </Typography>
                    <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                        {t('users.table.role')}
                    </Typography>
                    <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                        {t('users.table.status')}
                    </Typography>
                    <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                        {t('users.table.actions')}
                    </Typography>
                </Box>

                {/* User List - Scrollable */}
                <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
                    {rows.length === 0 ? (
                        <Box sx={{ textAlign: 'center', py: 8 }}>
                            <Typography sx={{ color: '#9CA3AF' }}>No users found</Typography>
                        </Box>
                    ) : (
                        <Box>
                            {rows.map((user) => {
                                const isActive = user.status === 'Active';

                                return (
                                    <Box
                                        key={user.id}
                                        sx={{
                                            display: 'grid',
                                            gridTemplateColumns: '2fr 2fr 2.5fr 1.5fr 2fr 120px',
                                            gap: 2,
                                            alignItems: 'center',
                                            px: 3,
                                            py: 2.5,
                                            borderBottom: '1px solid #E5E7EB',
                                            transition: 'all 0.2s',
                                            cursor: 'pointer',
                                            '&:hover': {
                                                bgcolor: '#F3F4F6',
                                                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                                            },
                                        }}
                                    >
                                        {/* First Name */}
                                        <Typography sx={{ fontSize: '0.95rem', fontWeight: 500, color: '#111827' }}>
                                            {user.firstName}
                                        </Typography>

                                        {/* Last Name */}
                                        <Typography sx={{ fontSize: '0.95rem', fontWeight: 500, color: '#111827' }}>
                                            {user.lastName}
                                        </Typography>

                                        {/* Email */}
                                        <Typography sx={{ fontSize: '0.9rem', color: '#6B7280' }}>
                                            {user.email}
                                        </Typography>

                                        {/* Role */}
                                        <Typography sx={{ fontSize: '0.9rem', color: '#6B7280' }}>
                                            {user.role}
                                        </Typography>

                                        {/* Status Toggle */}
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <Switch
                                                checked={isActive}
                                                onChange={() => {
                                                    if (isActive) {
                                                        onStatusChange(user, 'Inactive');
                                                    } else {
                                                        onStatusChange(user, 'Active');
                                                    }
                                                }}
                                                disabled={loading}
                                                sx={{
                                                    '& .MuiSwitch-switchBase.Mui-checked': {
                                                        color: '#3B82F6',
                                                    },
                                                    '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                                        bgcolor: '#3B82F6',
                                                    },
                                                }}
                                            />
                                            <Typography
                                                sx={{
                                                    fontSize: '0.9rem',
                                                    color: isActive ? '#3B82F6' : '#6B7280',
                                                    fontWeight: 500,
                                                }}
                                            >
                                                {isActive ? 'Active' : 'Inactive'}
                                            </Typography>
                                        </Box>

                                        {/* Actions */}
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <Tooltip title="Edit user" placement="top" arrow>
                                                <IconButton
                                                    size="small"
                                                    onClick={() => onEdit(user)}
                                                    disabled={loading}
                                                    sx={{
                                                        bgcolor: '#DBEAFE',
                                                        color: '#3B82F6',
                                                        borderRadius: '8px',
                                                        width: 36,
                                                        height: 36,
                                                        '&:hover': {
                                                            bgcolor: '#BFDBFE',
                                                        },
                                                    }}
                                                >
                                                    <EditIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                            {onDelete && (
                                                <Tooltip title="Delete user" placement="top" arrow>
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => onDelete(user)}
                                                        disabled={loading}
                                                        sx={{
                                                            bgcolor: '#FEE2E2',
                                                            color: '#EF4444',
                                                            borderRadius: '8px',
                                                            width: 36,
                                                            height: 36,
                                                            '&:hover': {
                                                                bgcolor: '#FECACA',
                                                            },
                                                        }}
                                                    >
                                                        <DeleteIcon fontSize="small" />
                                                    </IconButton>
                                                </Tooltip>
                                            )}
                                        </Box>
                                    </Box>
                                );
                            })}
                        </Box>
                    )}
                </Box>

                {/* Pagination Info - Inside Container */}
                <Box
                    sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        px: 3,
                        py: 2.5,
                        bgcolor: 'white',
                        flexShrink: 0,
                    }}
                >
                    <Typography sx={{ fontSize: '0.875rem', color: '#6B7280' }}>
                        Showing {startIndex} to {endIndex} of {totalCount} results
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        {/* Previous Arrow */}
                        <Box
                            onClick={page === 1 ? undefined : handlePreviousPage}
                            sx={{
                                width: 32,
                                height: 32,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '6px',
                                border: '1px solid #D1D5DB',
                                bgcolor: 'white',
                                cursor: page === 1 ? 'not-allowed' : 'pointer',
                                color: page === 1 ? '#D1D5DB' : '#6B7280',
                                '&:hover': {
                                    bgcolor: page === 1 ? 'white' : '#F9FAFB',
                                },
                            }}
                        >
                            &lt;
                        </Box>

                        {/* Page Numbers */}
                        {getPageNumbers().map((pageNum) => (
                            <Box
                                key={pageNum}
                                onClick={() => handlePageClick(pageNum)}
                                sx={{
                                    width: 32,
                                    height: 32,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    borderRadius: '6px',
                                    border: '1px solid',
                                    borderColor: page === pageNum ? '#3B82F6' : '#D1D5DB',
                                    bgcolor: page === pageNum ? '#3B82F6' : 'white',
                                    color: page === pageNum ? 'white' : '#374151',
                                    fontSize: '0.875rem',
                                    fontWeight: 500,
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    '&:hover': {
                                        bgcolor: page === pageNum ? '#3B82F6' : '#F9FAFB',
                                    },
                                }}
                            >
                                {pageNum}
                            </Box>
                        ))}

                        {/* Next Arrow */}
                        <Box
                            onClick={page === totalPages ? undefined : handleNextPage}
                            sx={{
                                width: 32,
                                height: 32,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '6px',
                                border: '1px solid #D1D5DB',
                                bgcolor: 'white',
                                cursor: page === totalPages ? 'not-allowed' : 'pointer',
                                color: page === totalPages ? '#D1D5DB' : '#6B7280',
                                '&:hover': {
                                    bgcolor: page === totalPages ? 'white' : '#F9FAFB',
                                },
                            }}
                        >
                            &gt;
                        </Box>
                    </Box>
                </Box>
            </Box>
        </Box>
    );
};

export default UserTable;
