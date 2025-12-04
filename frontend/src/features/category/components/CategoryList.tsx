/**
 * Category List Component
 * Displays categories in a modern card-based list format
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
import { Category, CategoryStatus } from '../types/category.types';

/**
 * Category List Props
 */
export interface CategoryListProps {
    /**
     * List of categories to display
     */
    categories: Category[];
    /**
     * Handler for edit action
     */
    onEdit: (category: Category) => void;
    /**
     * Handler for activate action
     */
    onActivate: (id: string) => void;
    /**
     * Handler for deactivate action
     */
    onDeactivate: (id: string) => void;
    /**
     * Handler for delete action
     */
    onDelete: (id: string) => void;
    /**
     * Whether actions are disabled
     */
    disabled?: boolean;
}

/**
 * Format date for display
 */
const formatDate = (dateString: string | undefined): string => {
    if (!dateString) return 'N/A';
    try {
        const date = new Date(dateString);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const month = months[date.getMonth()];
        const day = date.getDate();
        const year = date.getFullYear();
        return `${month} ${day}, ${year}`;
    } catch {
        return dateString;
    }
};

/**
 * Category List Component
 * @param props - Component props
 * @returns JSX Element
 */
export const CategoryList: React.FC<CategoryListProps> = ({
    categories,
    onEdit,
    onActivate,
    onDeactivate,
    onDelete,
    disabled = false,
}) => {
    const [sortOrder, setSortOrder] = React.useState<'asc' | 'desc'>('asc');
    const [currentPage, setCurrentPage] = React.useState(1);
    const itemsPerPage = 10;

    const handleSort = () => {
        setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        setCurrentPage(1); // Reset to first page when sorting
    };

    const sortedCategories = React.useMemo(() => {
        const sorted = [...categories];
        sorted.sort((a, b) => {
            const comparison = a.name.localeCompare(b.name);
            return sortOrder === 'asc' ? comparison : -comparison;
        });
        return sorted;
    }, [categories, sortOrder]);

    // Calculate pagination
    const totalPages = Math.ceil(sortedCategories.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const paginatedCategories = sortedCategories.slice(startIndex, endIndex);

    const handlePreviousPage = () => {
        if (currentPage > 1) {
            setCurrentPage(currentPage - 1);
        }
    };

    const handleNextPage = () => {
        if (currentPage < totalPages) {
            setCurrentPage(currentPage + 1);
        }
    };

    // Reset to page 1 if categories change
    React.useEffect(() => {
        setCurrentPage(1);
    }, [categories.length]);

    return (
        <Box sx={{ mx: 3 }}>
            {/* Container with border */}
            <Box
                sx={{
                    border: '1px solid #000000',
                    borderRadius: '12px',
                    bgcolor: 'white',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    height: '750px', // Increased height for container
                }}
            >
                {/* Table Header */}
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: '2fr 1.5fr 1.8fr 1.5fr 120px',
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
                    onClick={handleSort}
                >
                    <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                        Category Name
                    </Typography>
                    <UnfoldMoreIcon sx={{ fontSize: '1.2rem', color: '#9CA3AF', ml: 0.5 }} />
                </Box>
                <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                    Associated Projects
                </Typography>
                <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                    Status
                </Typography>
                <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                    Last Modified
                </Typography>
                <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                    Actions
                </Typography>
            </Box>

                {/* Category List - Scrollable */}
                <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
                    {sortedCategories.length === 0 ? (
                        <Box sx={{ textAlign: 'center', py: 8 }}>
                            <Typography sx={{ color: '#9CA3AF' }}>No categories found</Typography>
                        </Box>
                    ) : (
                        <Box>
                        {paginatedCategories.map((category) => {
                        const isActive = category.status === CategoryStatus.ACTIVE;
                        const lastModified = formatDate(category.updated_at);
                        const hasProjects = (category.project_count || 0) > 0;
                        const canDelete = !hasProjects;

                        return (
                            <Box
                                key={category.id}
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: '2fr 1.5fr 1.8fr 1.5fr 120px',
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
                                {/* Category Name */}
                                <Typography sx={{ fontSize: '0.95rem', fontWeight: 500, color: '#111827' }}>
                                    {category.name}
                                </Typography>

                                {/* Associated Projects Count */}
                                <Typography sx={{ fontSize: '0.9rem', color: '#6B7280' }}>
                                    {category.project_count || 0} {category.project_count === 1 ? 'project' : 'projects'}
                                </Typography>

                                {/* Status Toggle */}
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Switch
                                        checked={isActive}
                                        onChange={() => {
                                            if (isActive) {
                                                onDeactivate(category.id);
                                            } else {
                                                onActivate(category.id);
                                            }
                                        }}
                                        disabled={disabled}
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

                                {/* Last Modified */}
                                <Typography sx={{ fontSize: '0.9rem', color: '#6B7280' }}>
                                    {lastModified}
                                </Typography>

                                {/* Actions */}
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <IconButton
                                        size="small"
                                        onClick={() => onEdit(category)}
                                        disabled={disabled}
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
                                    <Tooltip
                                        title={
                                            !canDelete
                                                ? `Cannot delete this category. It is associated with ${category.project_count} ${category.project_count === 1 ? 'project' : 'projects'}.`
                                                : ''
                                        }
                                        placement="top"
                                        arrow
                                    >
                                        <span>
                                            <IconButton
                                                size="small"
                                                onClick={() => canDelete && onDelete(category.id)}
                                                disabled={disabled || !canDelete}
                                                sx={{
                                                    bgcolor: !canDelete ? '#F3F4F6' : '#FEE2E2',
                                                    color: !canDelete ? '#9CA3AF' : '#EF4444',
                                                    borderRadius: '8px',
                                                    width: 36,
                                                    height: 36,
                                                    cursor: !canDelete ? 'not-allowed' : 'pointer',
                                                    '&:hover': {
                                                        bgcolor: !canDelete ? '#F3F4F6' : '#FECACA',
                                                    },
                                                    '&.Mui-disabled': {
                                                        bgcolor: !canDelete ? '#F3F4F6' : '#FEE2E2',
                                                        color: !canDelete ? '#9CA3AF' : '#EF4444',
                                                    },
                                                }}
                                            >
                                                <DeleteIcon fontSize="small" />
                                            </IconButton>
                                        </span>
                                    </Tooltip>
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
                        Showing {startIndex + 1} to {Math.min(endIndex, sortedCategories.length)} of {sortedCategories.length} results
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        {/* Previous Arrow */}
                        <Box
                            onClick={currentPage === 1 ? undefined : handlePreviousPage}
                            sx={{
                                width: 32,
                                height: 32,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '6px',
                                border: '1px solid #D1D5DB',
                                bgcolor: 'white',
                                cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                                color: currentPage === 1 ? '#D1D5DB' : '#6B7280',
                                '&:hover': {
                                    bgcolor: currentPage === 1 ? 'white' : '#F9FAFB',
                                },
                            }}
                        >
                            &lt;
                        </Box>

                        {/* Page Numbers */}
                        {[...Array(Math.min(totalPages, 3))].map((_, idx) => {
                            const pageNum = idx + 1;
                            return (
                                <Box
                                    key={pageNum}
                                    onClick={() => setCurrentPage(pageNum)}
                                    sx={{
                                        width: 32,
                                        height: 32,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        borderRadius: '6px',
                                        border: '1px solid',
                                        borderColor: currentPage === pageNum ? '#3B82F6' : '#D1D5DB',
                                        bgcolor: currentPage === pageNum ? '#3B82F6' : 'white',
                                        color: currentPage === pageNum ? 'white' : '#374151',
                                        fontSize: '0.875rem',
                                        fontWeight: 500,
                                        cursor: 'pointer',
                                        transition: 'all 0.2s',
                                        '&:hover': {
                                            bgcolor: currentPage === pageNum ? '#3B82F6' : '#F9FAFB',
                                        },
                                    }}
                                >
                                    {pageNum}
                                </Box>
                            );
                        })}

                        {/* Next Arrow */}
                        <Box
                            onClick={currentPage === totalPages ? undefined : handleNextPage}
                            sx={{
                                width: 32,
                                height: 32,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '6px',
                                border: '1px solid #D1D5DB',
                                bgcolor: 'white',
                                cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                                color: currentPage === totalPages ? '#D1D5DB' : '#6B7280',
                                '&:hover': {
                                    bgcolor: currentPage === totalPages ? 'white' : '#F9FAFB',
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

export default CategoryList;
