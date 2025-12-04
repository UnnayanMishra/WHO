/**
 * Evaluation Criteria Management Page
 * Main page for managing evaluation criteria - matches Category Management design
 */
import React, { useState, useCallback } from 'react';
import { Box, Typography, TextField, InputAdornment, Button } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useEvaluationCriteriaManagement } from '../hooks/useEvaluationCriteriaManagement';
import { EvaluationCriteriaForm, EvaluationCriteriaList, ConfirmationDialog } from '../components';
import { EvaluationCriterion } from '../types/evaluation-criteria.types';
import { SuccessModal } from '../../../components/shared';

/**
 * Evaluation Criteria Management Page Component
 */
const EvaluationCriteriaManagement: React.FC = () => {
    const {
        filteredCriteria,
        isLoading,
        isMutating,
        searchTerm,
        setSearchTerm,
        handleCreate,
        handleUpdate,
        handleActivate,
        handleDeactivate,
        handleDelete,
    } = useEvaluationCriteriaManagement();

    const [formOpen, setFormOpen] = useState(false);
    const [editingCriterion, setEditingCriterion] = useState<EvaluationCriterion | undefined>(undefined);
    const [confirmationDialog, setConfirmationDialog] = useState<{
        open: boolean;
        type: 'activate' | 'deactivate' | 'delete';
        criterionId: string;
        criterionName: string;
    }>({
        open: false,
        type: 'delete',
        criterionId: '',
        criterionName: '',
    });

    const [successModal, setSuccessModal] = useState<{
        open: boolean;
        message: string;
    }>({
        open: false,
        message: '',
    });

    const handleCreateClick = useCallback(() => {
        setEditingCriterion(undefined);
        setFormOpen(true);
    }, []);

    const handleEditClick = useCallback((criterion: EvaluationCriterion) => {
        setEditingCriterion(criterion);
        setFormOpen(true);
    }, []);

    const handleFormSubmit = useCallback(
        async (data: { name: string; systemPrompt: string }) => {
            try {
                if (editingCriterion) {
                    await handleUpdate(editingCriterion.id, data);
                    setFormOpen(false);
                    setEditingCriterion(undefined);
                    setSuccessModal({
                        open: true,
                        message: 'Evaluation Criteria Updated',
                    });
                } else {
                    await handleCreate(data);
                    setFormOpen(false);
                    setSuccessModal({
                        open: true,
                        message: 'Evaluation Criteria Created',
                    });
                }
            } catch (error) {
                throw error;
            }
        },
        [editingCriterion, handleCreate, handleUpdate]
    );

    const handleConfirm = useCallback(async () => {
        const { type, criterionId } = confirmationDialog;
        try {
            switch (type) {
                case 'activate':
                    await handleActivate(criterionId);
                    setConfirmationDialog({ ...confirmationDialog, open: false });
                    setSuccessModal({
                        open: true,
                        message: 'Evaluation Criteria Activated',
                    });
                    break;
                case 'deactivate':
                    await handleDeactivate(criterionId);
                    setConfirmationDialog({ ...confirmationDialog, open: false });
                    setSuccessModal({
                        open: true,
                        message: 'Evaluation Criteria Deactivated',
                    });
                    break;
                case 'delete':
                    await handleDelete(criterionId);
                    setConfirmationDialog({ ...confirmationDialog, open: false });
                    setSuccessModal({
                        open: true,
                        message: 'Evaluation Criteria Deleted',
                    });
                    break;
            }
        } catch (error) {
            // Error handling is done in the hook
        }
    }, [confirmationDialog, handleActivate, handleDeactivate, handleDelete]);

    const getConfirmationProps = () => {
        const { type, criterionName } = confirmationDialog;
        switch (type) {
            case 'activate':
                return {
                    title: 'Activate Evaluation Criteria',
                    message: `Are you sure you want to activate "${criterionName}"?`,
                    confirmText: 'Activate',
                    confirmColor: 'primary' as const,
                };
            case 'deactivate':
                return {
                    title: 'Deactivate Evaluation Criteria',
                    message: `Are you sure you want to deactivate "${criterionName}"?`,
                    confirmText: 'Deactivate',
                    confirmColor: 'primary' as const,
                };
            case 'delete':
                return {
                    title: 'Delete Evaluation Criteria',
                    message: `Are you sure you want to delete "${criterionName}"? This action cannot be undone.`,
                    confirmText: 'Delete',
                    confirmColor: 'error' as const,
                };
        }
    };

    return (
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
            {/* Page Header - Title, Subtitle, Search and Button */}
            <Box sx={{ mb: 5, mt: 2, mx: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
                {/* Left side - Title and Subtitle */}
                <Box>
                    <Typography
                        variant="h5"
                        component="h1"
                        sx={{
                            fontWeight: 700,
                            mb: 0.25,
                            color: '#111827',
                            fontSize: '1.5rem',
                        }}
                    >
                        Evaluation criteria
                    </Typography>
                    <Typography
                        variant="body2"
                        sx={{
                            color: '#6B7280',
                            fontSize: '0.9rem',
                        }}
                    >
                        Manage evaluation criteria for RFP assessments
                    </Typography>
                </Box>

                {/* Right side - Search and Create Button */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <TextField
                        placeholder="Search"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        size="small"
                        sx={{
                            width: 220,
                            '& .MuiInputBase-root': {
                                bgcolor: '#E5E7EB',
                                borderRadius: '8px',
                                fontSize: '0.9rem',
                                height: 38,
                                '& fieldset': {
                                    borderColor: '#3B82F6',
                                    borderWidth: '1.5px',
                                },
                                '&:hover fieldset': {
                                    borderColor: '#2563EB',
                                },
                                '&.Mui-focused fieldset': {
                                    borderColor: '#3B82F6',
                                    borderWidth: '2px',
                                },
                            },
                            '& .MuiInputBase-input': {
                                color: '#374151',
                                '&::placeholder': {
                                    color: '#6B7280',
                                    opacity: 1,
                                },
                            },
                        }}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon sx={{ fontSize: '1.1rem', color: '#3B82F6' }} />
                                </InputAdornment>
                            ),
                        }}
                    />

                    <Button
                        variant="contained"
                        onClick={handleCreateClick}
                        startIcon={<span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>+</span>}
                        sx={{
                            bgcolor: '#3B82F6',
                            color: 'white',
                            textTransform: 'none',
                            borderRadius: '8px',
                            px: 2.5,
                            py: 1,
                            height: 38,
                            fontSize: '0.9rem',
                            fontWeight: 600,
                            boxShadow: 'none',
                            '&:hover': {
                                bgcolor: '#2563EB',
                                boxShadow: 'none',
                            },
                        }}
                    >
                        Add Criteria
                    </Button>
                </Box>
            </Box>

            {/* Criteria List */}
            <Box sx={{ flex: 1, overflow: 'hidden', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                {isLoading ? (
                    <Box sx={{ textAlign: 'center', py: 8 }}>
                        <Typography sx={{ color: '#6B7280' }}>Loading evaluation criteria...</Typography>
                    </Box>
                ) : (
                    <EvaluationCriteriaList
                        criteria={filteredCriteria}
                        onEdit={handleEditClick}
                        onActivate={(id) => {
                            const criterion = filteredCriteria.find((c) => c.id === id);
                            if (criterion) {
                                setConfirmationDialog({
                                    open: true,
                                    type: 'activate',
                                    criterionId: id,
                                    criterionName: criterion.name,
                                });
                            }
                        }}
                        onDeactivate={(id) => {
                            const criterion = filteredCriteria.find((c) => c.id === id);
                            if (criterion) {
                                setConfirmationDialog({
                                    open: true,
                                    type: 'deactivate',
                                    criterionId: id,
                                    criterionName: criterion.name,
                                });
                            }
                        }}
                        onDelete={(id) => {
                            const criterion = filteredCriteria.find((c) => c.id === id);
                            if (criterion) {
                                setConfirmationDialog({
                                    open: true,
                                    type: 'delete',
                                    criterionId: id,
                                    criterionName: criterion.name,
                                });
                            }
                        }}
                        disabled={isMutating}
                    />
                )}
            </Box>

            <EvaluationCriteriaForm
                open={formOpen}
                criterion={editingCriterion}
                onClose={() => {
                    setFormOpen(false);
                    setEditingCriterion(undefined);
                }}
                onSubmit={handleFormSubmit}
                isSubmitting={isMutating}
            />

            <ConfirmationDialog
                open={confirmationDialog.open}
                {...getConfirmationProps()!}
                onConfirm={handleConfirm}
                onCancel={() => setConfirmationDialog({ ...confirmationDialog, open: false })}
                loading={isMutating}
            />

            <SuccessModal
                open={successModal.open}
                message={successModal.message}
                onClose={() => setSuccessModal({ open: false, message: '' })}
                autoCloseDuration={1000}
            />
        </Box>
    );
};

export default EvaluationCriteriaManagement;
