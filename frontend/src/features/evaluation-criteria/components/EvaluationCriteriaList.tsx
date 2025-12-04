/**
 * Evaluation Criteria List Component
 * Displays evaluation criteria in a modern card-based list format
 */
import React from 'react';
import {
    Box,
    Typography,
    Switch,
    IconButton,
} from '@mui/material';
import {
    Edit as EditIcon,
    Delete as DeleteIcon,
    UnfoldMore as UnfoldMoreIcon,
} from '@mui/icons-material';
import { EvaluationCriterion, EvaluationCriteriaStatus } from '../types/evaluation-criteria.types';

/**
 * Evaluation Criteria List Props
 */
export interface EvaluationCriteriaListProps {
    /**
     * List of evaluation criteria to display
     */
    criteria: EvaluationCriterion[];
    /**
     * Handler for edit action
     */
    onEdit: (criterion: EvaluationCriterion) => void;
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
 * Evaluation Criteria List Component
 * @param props - Component props
 * @returns JSX Element
 */
export const EvaluationCriteriaList: React.FC<EvaluationCriteriaListProps> = ({
    criteria,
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

    const sortedCriteria = React.useMemo(() => {
        const sorted = [...criteria];
        sorted.sort((a, b) => {
            const comparison = a.name.localeCompare(b.name);
            return sortOrder === 'asc' ? comparison : -comparison;
        });
        return sorted;
    }, [criteria, sortOrder]);

    // Calculate pagination
    const totalPages = Math.ceil(sortedCriteria.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const paginatedCriteria = sortedCriteria.slice(startIndex, endIndex);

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

    // Reset to page 1 if criteria change
    React.useEffect(() => {
        setCurrentPage(1);
    }, [criteria.length]);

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
                    height: '750px',
                }}
            >
                {/* Table Header */}
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: '2fr 2.5fr 1.5fr 1.5fr 120px',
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
                        Criterion Name
                    </Typography>
                    <UnfoldMoreIcon sx={{ fontSize: '1.2rem', color: '#9CA3AF', ml: 0.5 }} />
                </Box>
                <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#374151' }}>
                    System Prompt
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

                {/* Criteria List - Scrollable */}
                <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
                    {sortedCriteria.length === 0 ? (
                        <Box sx={{ textAlign: 'center', py: 8 }}>
                            <Typography sx={{ color: '#9CA3AF' }}>No evaluation criteria found</Typography>
                        </Box>
                    ) : (
                        <Box>
                        {paginatedCriteria.map((criterion) => {
                        const isActive = criterion.status === EvaluationCriteriaStatus.ACTIVE;

                        return (
                            <Box
                                key={criterion.id}
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: '2fr 2.5fr 1.5fr 1.5fr 120px',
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
                                {/* Criterion Name */}
                                <Typography sx={{ fontSize: '0.95rem', fontWeight: 500, color: '#111827' }}>
                                    {criterion.name}
                                </Typography>

                                {/* System Prompt */}
                                <Typography
                                    sx={{
                                        fontSize: '0.9rem',
                                        color: '#6B7280',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    {criterion.systemPrompt}
                                </Typography>

                                {/* Status Toggle */}
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Switch
                                        checked={isActive}
                                        onChange={() => {
                                            if (isActive) {
                                                onDeactivate(criterion.id);
                                            } else {
                                                onActivate(criterion.id);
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
                                    {formatDate(criterion.updated_at)}
                                </Typography>

                                {/* Actions */}
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <IconButton
                                        size="small"
                                        onClick={() => onEdit(criterion)}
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
                                    <IconButton
                                        size="small"
                                        onClick={() => onDelete(criterion.id)}
                                        disabled={disabled}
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
                        Showing {startIndex + 1} to {Math.min(endIndex, sortedCriteria.length)} of {sortedCriteria.length} results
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

export default EvaluationCriteriaList;
