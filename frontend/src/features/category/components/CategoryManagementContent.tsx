/**
 * Category Management Content Component (without layout wrapper)
 * Used inside ConfigurationList sidebar layout
 */
import React, { useState, useCallback } from 'react';
import { Box, Typography, TextField, InputAdornment, Button } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useCategoryManagement } from '../hooks/useCategoryManagement';
import { CategoryForm, CategoryList, ConfirmationDialog } from '../components';
import { Category } from '../types/category.types';
import { SuccessModal } from '../../../components/shared';

/**
 * Category Management Content Component
 * @returns JSX Element
 */
export const CategoryManagementContent: React.FC = () => {
    const {
        filteredCategories,
        isLoading,
        isMutating,
        searchTerm,
        setSearchTerm,
        handleCreate,
        handleUpdate,
        handleActivate,
        handleDeactivate,
        handleDelete,
    } = useCategoryManagement();

    const [formOpen, setFormOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<Category | undefined>(undefined);
    const [confirmationDialog, setConfirmationDialog] = useState<{
        open: boolean;
        type: 'activate' | 'deactivate' | 'delete';
        categoryId: string;
        categoryName: string;
    }>({
        open: false,
        type: 'delete',
        categoryId: '',
        categoryName: '',
    });

    const [successModal, setSuccessModal] = useState<{
        open: boolean;
        message: string;
    }>({
        open: false,
        message: '',
    });

    /**
     * Handle create button click
     */
    const handleCreateClick = useCallback(() => {
        setEditingCategory(undefined);
        setFormOpen(true);
    }, []);

    /**
     * Handle edit button click
     */
    const handleEditClick = useCallback((category: Category) => {
        setEditingCategory(category);
        setFormOpen(true);
    }, []);

    /**
     * Handle form submission
     */
    const handleFormSubmit = useCallback(
        async (data: { name: string }) => {
            try {
                if (editingCategory) {
                    await handleUpdate(editingCategory.id, data);
                    setFormOpen(false);
                    setEditingCategory(undefined);
                    setSuccessModal({
                        open: true,
                        message: 'Category Updated',
                    });
                } else {
                    await handleCreate(data);
                    setFormOpen(false);
                    setSuccessModal({
                        open: true,
                        message: 'Category Created',
                    });
                }
            } catch (error) {
                throw error;
            }
        },
        [editingCategory, handleCreate, handleUpdate]
    );

    /**
     * Handle confirmation dialog confirm
     */
    const handleConfirm = useCallback(async () => {
        const { type, categoryId } = confirmationDialog;
        try {
            switch (type) {
                case 'activate':
                    await handleActivate(categoryId);
                    setConfirmationDialog({ ...confirmationDialog, open: false });
                    setSuccessModal({
                        open: true,
                        message: 'Category Activated',
                    });
                    break;
                case 'deactivate':
                    await handleDeactivate(categoryId);
                    setConfirmationDialog({ ...confirmationDialog, open: false });
                    setSuccessModal({
                        open: true,
                        message: 'Category Deactivated',
                    });
                    break;
                case 'delete':
                    await handleDelete(categoryId);
                    setConfirmationDialog({ ...confirmationDialog, open: false });
                    setSuccessModal({
                        open: true,
                        message: 'Category Deleted',
                    });
                    break;
            }
        } catch (error) {
            // Error handling is done in the hook
        }
    }, [confirmationDialog, handleActivate, handleDeactivate, handleDelete]);

    /**
     * Get confirmation dialog props based on type
     */
    const getConfirmationProps = () => {
        const { type, categoryName } = confirmationDialog;
        switch (type) {
            case 'activate':
                return {
                    title: 'Activate Category',
                    message: `Are you sure you want to activate "${categoryName}"?`,
                    confirmText: 'Activate',
                    confirmColor: 'primary' as const,
                };
            case 'deactivate':
                return {
                    title: 'Deactivate Category',
                    message: `Are you sure you want to deactivate "${categoryName}"?`,
                    confirmText: 'Deactivate',
                    confirmColor: 'primary' as const,
                };
            case 'delete':
                return {
                    title: 'Delete Category',
                    message: `Are you sure you want to delete "${categoryName}"? This action cannot be undone.`,
                    confirmText: 'Delete',
                    confirmColor: 'error' as const,
                };
        }
    };

    return (
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
            {/* Page Header - Left side with Search and Button on Right */}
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
                        Category Management
                    </Typography>
                    <Typography
                        variant="body2"
                        sx={{
                            color: '#6B7280',
                            fontSize: '0.9rem',
                        }}
                    >
                        Manage RFP categories for project organization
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
                        Create Category
                    </Button>
                </Box>
            </Box>

            {/* Category List */}
            <Box sx={{ flex: 1, overflow: 'hidden', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                {isLoading ? (
                    <Box sx={{ textAlign: 'center', py: 8 }}>
                        <Typography sx={{ color: '#6B7280' }}>Loading categories...</Typography>
                    </Box>
                ) : (
                    <CategoryList
                    categories={filteredCategories}
                    onEdit={handleEditClick}
                    onActivate={(id) => {
                        const category = filteredCategories.find((c) => c.id === id);
                        if (category) {
                            setConfirmationDialog({
                                open: true,
                                type: 'activate',
                                categoryId: id,
                                categoryName: category.name,
                            });
                        }
                    }}
                    onDeactivate={(id) => {
                        const category = filteredCategories.find((c) => c.id === id);
                        if (category) {
                            setConfirmationDialog({
                                open: true,
                                type: 'deactivate',
                                categoryId: id,
                                categoryName: category.name,
                            });
                        }
                    }}
                    onDelete={(id) => {
                        const category = filteredCategories.find((c) => c.id === id);
                        if (category) {
                            setConfirmationDialog({
                                open: true,
                                type: 'delete',
                                categoryId: id,
                                categoryName: category.name,
                            });
                        }
                    }}
                    disabled={isMutating}
                    />
                )}
            </Box>

            <CategoryForm
                open={formOpen}
                category={editingCategory}
                onClose={() => {
                    setFormOpen(false);
                    setEditingCategory(undefined);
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

export default CategoryManagementContent;
