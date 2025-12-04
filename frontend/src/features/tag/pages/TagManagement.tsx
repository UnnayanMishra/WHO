/**
 * Tag Management Page
 */
import React, { useState, useCallback } from 'react';
import { Box, Typography, TextField, InputAdornment, Button } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useTagManagement } from '../hooks/useTagManagement';
import { TagForm, TagTable, ConfirmationDialog } from '../components';
import { Tag } from '../types/tag.types';
import { SuccessModal } from '../../../components/shared';

const TagManagement: React.FC = () => {
    const { tags, isLoading, isMutating, handleCreate, handleUpdate, handleActivate, handleDeactivate, handleDelete } =
        useTagManagement();

    const [searchTerm, setSearchTerm] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [editingTag, setEditingTag] = useState<Tag | undefined>(undefined);
    const [confirmationDialog, setConfirmationDialog] = useState<{
        open: boolean;
        type: 'activate' | 'deactivate' | 'delete';
        tagId: string;
        tagName: string;
    }>({
        open: false,
        type: 'delete',
        tagId: '',
        tagName: '',
    });

    const [successModal, setSuccessModal] = useState<{
        open: boolean;
        message: string;
    }>({
        open: false,
        message: '',
    });

    // Filter tags based on search term
    const filteredTags = React.useMemo(() => {
        if (!searchTerm.trim()) return tags;
        const searchLower = searchTerm.toLowerCase();
        return tags.filter((tag) =>
            tag.name.toLowerCase().includes(searchLower)
        );
    }, [tags, searchTerm]);

    const handleCreateClick = useCallback(() => {
        setEditingTag(undefined);
        setFormOpen(true);
    }, []);

    const handleEditClick = useCallback((tag: Tag) => {
        setEditingTag(tag);
        setFormOpen(true);
    }, []);

    const handleFormSubmit = useCallback(
        async (data: { name: string }) => {
            try {
                if (editingTag) {
                    await handleUpdate(editingTag.id, data);
                    setFormOpen(false);
                    setEditingTag(undefined);
                    setSuccessModal({
                        open: true,
                        message: 'Tag Updated',
                    });
                } else {
                    await handleCreate(data);
                    setFormOpen(false);
                    setSuccessModal({
                        open: true,
                        message: 'Tag Created',
                    });
                }
            } catch (error: any) {
                // Always re-throw error so TagForm can catch it and handle inline validation
                // Don't close modal - TagForm will handle it
                throw error;
            }
        },
        [editingTag, handleCreate, handleUpdate]
    );

    const handleConfirm = useCallback(async () => {
        const { type, tagId } = confirmationDialog;
        try {
            switch (type) {
                case 'activate':
                    await handleActivate(tagId);
                    setConfirmationDialog({ ...confirmationDialog, open: false });
                    setSuccessModal({
                        open: true,
                        message: 'Tag Activated',
                    });
                    break;
                case 'deactivate':
                    await handleDeactivate(tagId);
                    setConfirmationDialog({ ...confirmationDialog, open: false });
                    setSuccessModal({
                        open: true,
                        message: 'Tag Deactivated',
                    });
                    break;
                case 'delete':
                    await handleDelete(tagId);
                    setConfirmationDialog({ ...confirmationDialog, open: false });
                    setSuccessModal({
                        open: true,
                        message: 'Tag Deleted',
                    });
                    break;
            }
        } catch (error) {
            // Error handling is done in the hook
        }
    }, [confirmationDialog, handleActivate, handleDeactivate, handleDelete]);

    const getConfirmationProps = () => {
        const { type, tagName } = confirmationDialog;
        switch (type) {
            case 'activate':
                return {
                    title: 'Activate Tag',
                    message: `Are you sure you want to activate "${tagName}"?`,
                    confirmText: 'Activate',
                    confirmColor: 'primary' as const,
                };
            case 'deactivate':
                return {
                    title: 'Deactivate Tag',
                    message: `Are you sure you want to deactivate "${tagName}"?`,
                    confirmText: 'Deactivate',
                    confirmColor: 'primary' as const,
                };
            case 'delete':
                return {
                    title: 'Delete Tag',
                    message: `Are you sure you want to delete "${tagName}"? This action cannot be undone.`,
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
                        Tag Management
                    </Typography>
                    <Typography
                        variant="body2"
                        sx={{
                            color: '#6B7280',
                            fontSize: '0.9rem',
                        }}
                    >
                        Manage tags for project organization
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
                        Create Tag
                    </Button>
                </Box>
            </Box>

            {/* Tag List */}
            <Box sx={{ flex: 1, overflow: 'hidden', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                {isLoading ? (
                    <Box sx={{ textAlign: 'center', py: 8 }}>
                        <Typography sx={{ color: '#6B7280' }}>Loading tags...</Typography>
                    </Box>
                ) : (
                    <TagTable
                        tags={filteredTags}
                        onEdit={handleEditClick}
                        onActivate={(id) => {
                            const tag = filteredTags.find((t) => t.id === id);
                            if (tag) {
                                setConfirmationDialog({
                                    open: true,
                                    type: 'activate',
                                    tagId: id,
                                    tagName: tag.name,
                                });
                            }
                        }}
                        onDeactivate={(id) => {
                            const tag = filteredTags.find((t) => t.id === id);
                            if (tag) {
                                setConfirmationDialog({
                                    open: true,
                                    type: 'deactivate',
                                    tagId: id,
                                    tagName: tag.name,
                                });
                            }
                        }}
                        onDelete={(id) => {
                            const tag = filteredTags.find((t) => t.id === id);
                            if (tag) {
                                setConfirmationDialog({
                                    open: true,
                                    type: 'delete',
                                    tagId: id,
                                    tagName: tag.name,
                                });
                            }
                        }}
                        disabled={isMutating}
                    />
                )}
            </Box>

            <TagForm
                open={formOpen}
                tag={editingTag}
                onClose={() => {
                    setFormOpen(false);
                    setEditingTag(undefined);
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

export default TagManagement;

