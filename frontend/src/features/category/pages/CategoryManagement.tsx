/**
 * Category Management Page
 * Main page for managing categories
 */
import React, { useState, useCallback } from 'react';
import { Box, Typography } from '@mui/material';
import { SettingsLayout } from '@components/layout/SettingsLayout';
import { useCategoryManagement } from '../hooks/useCategoryManagement';
import { CategoryForm, CategoryList, ConfirmationDialog } from '../components';
import { Category } from '../types/category.types';

/**
 * Category Management Page Component
 * @returns JSX Element
 */
const CategoryManagement: React.FC = () => {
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
                } else {
                    await handleCreate(data);
                }
                // Only close form if operation succeeds
                setFormOpen(false);
                setEditingCategory(undefined);
            } catch (error) {
                // Error is handled by the hook, re-throw to keep form open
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
                    break;
                case 'deactivate':
                    await handleDeactivate(categoryId);
                    break;
                case 'delete':
                    await handleDelete(categoryId);
                    break;
            }
            // Only close dialog if operation succeeds
            setConfirmationDialog({ ...confirmationDialog, open: false });
        } catch (error) {
            // Error handling is done in the hook
            // Keep dialog open on error so user can retry or cancel
            // Don't close the dialog here - let the user decide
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
                    confirmColor: 'success' as const,
                };
            case 'deactivate':
                return {
                    title: 'Deactivate Category',
                    message: `Are you sure you want to deactivate "${categoryName}"?`,
                    confirmText: 'Deactivate',
                    confirmColor: 'warning' as const,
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
        <SettingsLayout
            onSearchChange={setSearchTerm}
            searchValue={searchTerm}
            showCreateButton={true}
            onCreateClick={handleCreateClick}
            createButtonLabel="Create Category"
        >
            {/* Main Content Card */}
            <Box
                sx={{
                    bgcolor: 'white',
                    borderRadius: '12px',
                    p: 3,
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                }}
            >
                {/* Page Header - Centered */}
                <Box sx={{ mb: 4, textAlign: 'center' }}>
                    <Typography
                        variant="h5"
                        component="h1"
                        sx={{
                            fontWeight: 700,
                            mb: 0.5,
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

                {/* Category List */}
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
            </Box>
        </SettingsLayout>
    );
};

export default CategoryManagement;
