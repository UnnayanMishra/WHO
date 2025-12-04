/**
 * User Management Page
 * Displays a sortable and searchable list of users with an Edit action
 */
import React, { useState } from 'react';
import { Box, Typography, TextField, InputAdornment, Button } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useUsersManagement } from '../hooks/useUsersManagement';
import { User } from '../types/user.types';
import UserFiltersBar from '../components/UserFilters';
import UserTable from '../components/UserTable';
import { AddUserModal, AddUserFormData } from '../components';
import { SuccessModal } from '../../../components/shared';
import { useNotification } from '@hooks/useNotification';
import { userService } from '../services/user.service';
import { ConfirmationDialog } from '@features/category/components';

/**
 * User Management page component
 * @returns JSX Element
 */
const UserManagement: React.FC = () => {
    const { t } = useTranslation('common');
    const { t: tMessages } = useTranslation('messages');
    const {
        users,
        totalCount,
        page,
        pageSize,
        loading,
        filters,
        setFilters,
        clearFilters,
        setPage,
        setPageSize,
        setSort,
    } = useUsersManagement();

    const [searchTerm, setSearchTerm] = useState('');

    const { showSuccess, showError } = useNotification();
    const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
    const queryClient = useQueryClient();

    const [confirmationDialog, setConfirmationDialog] = useState<{
        open: boolean;
        userId: string;
        userName: string;
    }>({
        open: false,
        userId: '',
        userName: '',
    });

    const [successModal, setSuccessModal] = useState<{
        open: boolean;
        message: string;
    }>({
        open: false,
        message: '',
    });

    // Query to fetch user data when editing
    const { data: editUserData, isLoading: isLoadingUser } = useQuery({
        queryKey: ['user', selectedUserId],
        queryFn: () => userService.getById(selectedUserId!),
        enabled: !!selectedUserId && isEditMode,
    });

    // Mutation for creating a new user
    const createUserMutation = useMutation({
        mutationFn: (formData: AddUserFormData) =>
            userService.create({
                firstName: formData.firstName,
                lastName: formData.lastName,
                email: formData.email,
                role: formData.role as 'ADMIN' | 'RFP_MANAGER',
            }),
        onSuccess: (createdUser) => {
            // Invalidate all user queries to refresh the list
            queryClient.invalidateQueries({ queryKey: ['users'] });

            // Close the create modal first
            setIsAddUserModalOpen(false);

            // Show success modal
            setSuccessModal({
                open: true,
                message: 'New User Added',
            });
        },
        onError: (error: any) => {
            // Don't show toast for 409 (email already exists) - handled inline in modal
            const isConflictError =
                error?.response?.status === 409 ||
                error?.status === 409 ||
                (error?.response?.data?.error_code === 'USER_ALREADY_EXISTS');

            if (!isConflictError) {
                showError(error.message || tMessages('users.addError'));
            }
        },
    });

    // Mutation for updating user
    const updateUserMutation = useMutation({
        mutationFn: ({ userId, data }: { userId: string; data: { firstName?: string; lastName?: string; email?: string; role?: 'ADMIN' | 'RFP_MANAGER' } }) =>
            userService.update(userId, data),
        onSuccess: (updatedUser) => {
            // Invalidate all user queries to refresh the list
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['user', updatedUser.id] });

            // Close the edit modal first
            setIsAddUserModalOpen(false);
            setIsEditMode(false);
            setSelectedUserId(null);

            // Show success modal
            setSuccessModal({
                open: true,
                message: 'User account has been updated',
            });
        },
        onError: (error: any) => {
            showError(error.message || tMessages('users.updateError'));
        },
    });

    // Mutation for updating user role (kept for backward compatibility with status toggle)
    const updateUserRoleMutation = useMutation({
        mutationFn: ({ userId, role }: { userId: string; role: 'ADMIN' | 'RFP_MANAGER' }) =>
            userService.updateRole(userId, role),
        onSuccess: (updatedUser) => {
            // Invalidate all user queries to refresh the list
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['user', updatedUser.id] });
            const translatedRole = updatedUser.role === 'ADMIN'
                ? t('users.filters.admin')
                : t('users.filters.rfpManager');
            showSuccess(tMessages('users.updateRoleSuccess', { role: translatedRole }));
            setIsAddUserModalOpen(false);
            setIsEditMode(false);
            setSelectedUserId(null);
        },
        onError: (error: any) => {
            showError(error.message || tMessages('users.updateRoleError'));
        },
    });

    // Mutation for updating user status
    const updateStatusMutation = useMutation({
        mutationFn: ({ userId, status }: { userId: string; status: 'Active' | 'Inactive' }) =>
            userService.updateStatus(userId, status),
        onSuccess: () => {
            // Invalidate all user queries to refresh the list
            queryClient.invalidateQueries({ queryKey: ['users'] });
            // Don't show success notification - status change is obvious from the UI
        },
        onError: (error: any) => {
            showError(error.message || tMessages('users.updateStatusError'));
        },
    });

    // Mutation for deleting user
    const deleteUserMutation = useMutation({
        mutationFn: (userId: string) => userService.delete(userId),
        onSuccess: () => {
            // Invalidate all user queries to refresh the list
            queryClient.invalidateQueries({ queryKey: ['users'] });

            // Close confirmation dialog first
            setConfirmationDialog({ open: false, userId: '', userName: '' });

            // Show success modal
            setSuccessModal({
                open: true,
                message: 'User account has been deleted',
            });
        },
        onError: (error: any) => {
            showError(error?.response?.data?.message || error?.message || 'Failed to delete user. Please try again.');
        },
    });

    const handleEdit = (user: User) => {
        setSelectedUserId(user.id);
        setIsEditMode(true);
        setIsAddUserModalOpen(true);
    };

    const handleStatusChange = (user: User, newStatus: 'Active' | 'Inactive') => {
        updateStatusMutation.mutate({ userId: user.id, status: newStatus });
    };

    const handleAddUser = () => {
        setIsEditMode(false);
        setSelectedUserId(null);
        setIsAddUserModalOpen(true);
    };

    const handleCloseAddUserModal = () => {
        setIsAddUserModalOpen(false);
        setIsEditMode(false);
        setSelectedUserId(null);
    };

    const handleSubmitAddUser = async (formData: AddUserFormData) => {
        if (isEditMode && selectedUserId) {
            // Update user with all editable fields in edit mode
            try {
                await updateUserMutation.mutateAsync({
                    userId: selectedUserId,
                    data: {
                        firstName: formData.firstName,
                        lastName: formData.lastName,
                        email: formData.email,
                        role: formData.role as 'ADMIN' | 'RFP_MANAGER',
                    },
                });
            } catch (error) {
                // Re-throw error so modal can handle it (especially for 409)
                throw error;
            }
        } else {
            // Create new user in add mode
            // Use mutateAsync to allow modal to catch errors
            try {
                await createUserMutation.mutateAsync(formData);
            } catch (error) {
                // Re-throw error so modal can handle it (especially for 409)
                throw error;
            }
        }
    };

    const handleDelete = (user: User) => {
        setConfirmationDialog({
            open: true,
            userId: user.id,
            userName: `${user.firstName} ${user.lastName}`,
        });
    };

    const handleConfirmDelete = async () => {
        await deleteUserMutation.mutateAsync(confirmationDialog.userId);
    };

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: '#F5F5F7', py: 3, px: 4 }}>
            {/* Main Content Card */}
            <Box
                sx={{
                    bgcolor: 'white',
                    borderRadius: '12px',
                    p: 3,
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                }}
            >
                {/* Page Header - Left side with Title, Right side with Search and Button */}
                <Box sx={{ mb: 5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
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
                            {t('users.title')}
                        </Typography>
                        <Typography
                            variant="body2"
                            sx={{
                                color: '#6B7280',
                                fontSize: '0.9rem',
                            }}
                        >
                            Manage Admin and RFP Manager user accounts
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
                            onClick={handleAddUser}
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
                            {t('users.addUser')}
                        </Button>
                    </Box>
                </Box>

                {/* User Table */}
                <Box sx={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                    {loading ? (
                        <Box sx={{ textAlign: 'center', py: 8 }}>
                            <Typography sx={{ color: '#6B7280' }}>Loading users...</Typography>
                        </Box>
                    ) : (
                        <UserTable
                            rows={users}
                            totalCount={totalCount}
                            page={page}
                            pageSize={pageSize}
                            loading={
                                loading ||
                                updateStatusMutation.isPending ||
                                createUserMutation.isPending ||
                                updateUserMutation.isPending ||
                                updateUserRoleMutation.isPending ||
                                deleteUserMutation.isPending
                            }
                            onPageChange={(nextPage, nextSize) => {
                                setPage(nextPage);
                                setPageSize(nextSize);
                            }}
                            onSortChange={(field) => setSort(field)}
                            onEdit={handleEdit}
                            onStatusChange={handleStatusChange}
                            onDelete={handleDelete}
                        />
                    )}
                </Box>

                {/* Add/Edit User Modal */}
                <AddUserModal
                    open={isAddUserModalOpen}
                    onClose={handleCloseAddUserModal}
                    onSubmit={handleSubmitAddUser}
                    loading={
                        createUserMutation.isPending ||
                        updateUserMutation.isPending ||
                        updateUserRoleMutation.isPending ||
                        isLoadingUser
                    }
                    isEdit={isEditMode}
                    userData={editUserData || null}
                />

                {/* Delete Confirmation Dialog */}
                <ConfirmationDialog
                    open={confirmationDialog.open}
                    title="Delete User"
                    message={`Are you sure you want to delete "${confirmationDialog.userName}"? This action cannot be undone.`}
                    confirmText="Delete"
                    confirmColor="error"
                    onConfirm={handleConfirmDelete}
                    onCancel={() => setConfirmationDialog({ open: false, userId: '', userName: '' })}
                    loading={deleteUserMutation.isPending}
                />

                {/* Success Modal */}
                <SuccessModal
                    open={successModal.open}
                    message={successModal.message}
                    onClose={() => setSuccessModal({ open: false, message: '' })}
                    autoCloseDuration={1000}
                />
            </Box>
        </Box>
    );
};

export default UserManagement;


