/**
 * ProjectDetailsStep Component
 * Step 1: Project Details form
 */
import React, { useState } from 'react';
import { Box, Typography, IconButton } from '@mui/material';
import { Autocomplete as MuiAutocomplete, AutocompleteRenderInputParams } from '@mui/material';
import { Formik, Form } from 'formik';
import * as Yup from 'yup';
import { TextField, Select, Button } from '@components/wrappers';
import { ProjectFormValues, UserRole } from '../../types/project.types';
import { useNotification } from '@hooks/useNotification';
import { useActiveCategories, useAllUsers } from '../../hooks/useProjects';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import { useDebounce } from '@hooks/useDebounce';

/**
 * Props for ProjectDetailsStep component
 */
interface ProjectDetailsStepProps {
  /**
   * Form values
   */
  values: ProjectFormValues;
  /**
   * Handler for values change
   */
  onChange: (values: Partial<ProjectFormValues>) => void;
  /**
   * Form errors
   */
  errors?: any;
  /**
   * Touched fields
   */
  touched?: any;
  /**
   * Whether the user is a superadmin (controls field editability)
   */
  isSuperAdmin?: boolean;
}

/**
 * Validation schema for step 1
 */
const step1ValidationSchema = Yup.object({
  projectName: Yup.string().required('Project Name is required'),
  description: Yup.string(),
  category_id: Yup.string().required('RFP Type is required'),
  users: Yup.array()
    .of(
      Yup.object({
        email: Yup.string().email('Invalid email address').required('Email is required'),
        role: Yup.string()
          .oneOf(Object.values(UserRole), 'Invalid role')
          .required('Role is required'),
      })
    )
    .test('users-validation', 'If users are provided, they must be valid', function (users) {
      if (!users || users.length === 0) {
        return true; // Users are optional
      }
      // If users are provided, validate each one
      return users.every((user) => {
        if (!user.email || !user.role) return false;
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email);
      });
    }),
});

/**
 * User Role options
 */
const userRoleOptions = Object.values(UserRole).map((role) => ({
  value: role,
  label: role,
}));

/**
 * ProjectDetailsStep Component
 * @param props - Component props
 * @returns JSX Element
 */
export const ProjectDetailsStep: React.FC<ProjectDetailsStepProps> = ({
  values,
  onChange,
  isSuperAdmin = false,
}) => {
  const { showError } = useNotification();

  // Fetch active categories
  const { data: categories = [], isLoading: categoriesLoading, error: categoriesError } = useActiveCategories();

  // State for user search
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [selectedUserEmail, setSelectedUserEmail] = useState('');
  const [selectedUserRole, setSelectedUserRole] = useState<UserRole>(UserRole.PANEL_MEMBER);

  // Debounce user search query (1 second delay)
  const debouncedSearchQuery = useDebounce(userSearchQuery, 1000);

  // Map UserRole to API role format
  const apiRole = selectedUserRole === UserRole.RFP_MANAGER ? 'RFP_MANAGER' : 'PANEL_MEMBER';

  // Fetch users with optional email search and role filter
  // Only search if query has at least 2 characters, otherwise fetch all users
  const { data: searchUsers = [], isLoading: usersLoading } = useAllUsers(
    debouncedSearchQuery.length >= 2 ? debouncedSearchQuery : undefined,
    apiRole, // Filter by selected role
    true // Always enabled, but search query is optional
  );

  // Transform categories to options
  const categoryOptions = React.useMemo(() => {
    if (!categories || !Array.isArray(categories) || categories.length === 0) {
      return [];
    }
    
    const options = categories
      .filter((category) => category && category.id && category.name) // Filter out invalid categories
      .map((category) => ({
        value: category.id,
        label: category.name,
      }));
    
    return options;
  }, [categories]);

  /**
   * Maps API role format to frontend UserRole enum
   * @param apiRole - Role from API (e.g., "RFP_MANAGER", "PANEL_MEMBER")
   * @returns UserRole enum value
   */
  const mapApiRoleToUserRole = (apiRole?: string): UserRole => {
    if (!apiRole) return UserRole.PANEL_MEMBER;
    
    const roleMap: Record<string, UserRole> = {
      'RFP_MANAGER': UserRole.RFP_MANAGER,
      'rfp_manager': UserRole.RFP_MANAGER,
      'PANEL_MEMBER': UserRole.PANEL_MEMBER,
      'panel_member': UserRole.PANEL_MEMBER,
    };
    
    return roleMap[apiRole.toUpperCase()] || UserRole.PANEL_MEMBER;
  };

  // Transform users to autocomplete options
  const userOptions = searchUsers.map((user) => ({
    label: user.email,
    value: user.email,
    email: user.email,
    userId: user.id,
    role: mapApiRoleToUserRole(user.role),
    name: user.first_name || user.last_name ? `${user.first_name || ''} ${user.last_name || ''}`.trim() : user.email,
  }));

  return (
    <Formik
      initialValues={values}
      validationSchema={step1ValidationSchema}
      enableReinitialize={true}
      onSubmit={() => {}}
    >
      {({ values: formValues, errors, touched, handleChange, handleBlur, setFieldValue, setFieldTouched }) => {
        // Sync form values with parent when user makes changes
        // Skip initial sync to avoid overwriting values loaded from API
        const isInitialMount = React.useRef(true);
        const onChangeRef = React.useRef(onChange);
        
        // Update ref when onChange changes
        React.useEffect(() => {
          onChangeRef.current = onChange;
        }, [onChange]);
        
        // Track previous values to detect actual changes
        const prevFormValuesRef = React.useRef(formValues);
        
        React.useEffect(() => {
          if (isInitialMount.current) {
            isInitialMount.current = false;
            prevFormValuesRef.current = formValues;
            return;
          }
          
          // Only sync if values actually changed (deep comparison for users array)
          const hasChanged = 
            prevFormValuesRef.current.projectName !== formValues.projectName ||
            prevFormValuesRef.current.description !== formValues.description ||
            prevFormValuesRef.current.category_id !== formValues.category_id ||
            prevFormValuesRef.current.dueDate !== formValues.dueDate ||
            JSON.stringify(prevFormValuesRef.current.users) !== JSON.stringify(formValues.users);
          
          if (hasChanged) {
            prevFormValuesRef.current = formValues;
            onChangeRef.current(formValues);
          }
          // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [formValues]);

        /**
         * Handles adding a user to the members list
         */
        const handleAddUser = () => {
          // Use selectedUserEmail if available, otherwise fall back to userSearchQuery (typed input)
          const emailToAdd = selectedUserEmail?.trim() || userSearchQuery?.trim();
          
          if (!emailToAdd || emailToAdd === '') {
            showError('Please select a user email');
            return;
          }

          // Validate email format
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(emailToAdd)) {
            showError('Please enter a valid email address');
            return;
          }

          // Check if user already exists
          const userExists = (formValues.users || []).some(
            (u) => u.email?.toLowerCase() === emailToAdd.toLowerCase()
          );

          if (userExists) {
            showError('User is already added');
            return;
          }

          // Find user ID from search results
          const foundUser = searchUsers.find((u) => u.email.toLowerCase() === emailToAdd.toLowerCase());
          const userId = foundUser?.id;

          // Add user to the list
          const newUsers = [...(formValues.users || []), { 
            email: emailToAdd, 
            role: selectedUserRole,
            user_id: userId,
          }];
          
          setFieldValue('users', newUsers);
          setFieldTouched('users', true);

          // Clear search
          setSelectedUserEmail('');
          setUserSearchQuery('');
        };

        /**
         * Handles removing a user from the list
         */
        const handleRemoveUser = (index: number) => {
          const newUsers = [...(formValues.users || [])];
          newUsers.splice(index, 1);
          setFieldValue('users', newUsers);
          setFieldTouched('users', true);
        };

        return (
          <Form>
            {/* Project Details Section - Card with modern design */}
            <Box
              sx={{
                background: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)',
                borderRadius: '16px',
                p: 4,
                mb: 4,
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 16px rgba(102, 126, 234, 0.08)',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mr: 2,
                  }}
                >
                  <Typography sx={{ fontSize: '1.5rem' }}>📋</Typography>
                </Box>
                <Box>
                  <Typography
                    sx={{
                      fontSize: '1.25rem',
                      fontWeight: 700,
                      color: '#1e293b',
                      letterSpacing: '-0.02em',
                    }}
                  >
                    Project Information
                  </Typography>
                  <Typography sx={{ fontSize: '0.875rem', color: '#64748b' }}>
                    Basic details about your project
                  </Typography>
                </Box>
              </Box>

              {/* Two Column Grid Layout */}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                  gap: 3,
                }}
              >
                {/* Project Name */}
                <Box>
                  <Typography
                    sx={{
                      color: '#475569',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      mb: 1,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}
                  >
                    Project Name
                  </Typography>
                  <TextField
                    name="projectName"
                    value={formValues.projectName}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    error={touched.projectName && !!errors.projectName}
                    helperText={touched.projectName && errors.projectName ? String(errors.projectName) : undefined}
                    fullWidth
                    disabled={!isSuperAdmin}
                    placeholder="Enter project name..."
                    InputProps={{ readOnly: !isSuperAdmin }}
                    sx={{
                      '& .MuiInputBase-root': {
                        bgcolor: 'white',
                        borderRadius: '12px',
                        fontSize: '0.95rem',
                        '& fieldset': {
                          borderColor: '#e2e8f0',
                          borderWidth: '2px',
                        },
                        '&:hover fieldset': {
                          borderColor: '#cbd5e1',
                        },
                        '&.Mui-focused fieldset': {
                          borderColor: '#667eea',
                          borderWidth: '2px',
                          boxShadow: '0 0 0 4px rgba(102, 126, 234, 0.1)',
                        },
                      },
                      '& .MuiInputBase-input': {
                        color: '#1e293b',
                        fontWeight: 500,
                        py: 1.5,
                        '&::placeholder': {
                          color: '#94a3b8',
                          opacity: 1,
                        },
                      },
                      '& .MuiFormHelperText-root': {
                        color: '#ef4444',
                        fontWeight: 500,
                      },
                    }}
                  />
                </Box>

                {/* RFP Type */}
                <Box>
                  <Typography
                    sx={{
                      color: '#475569',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      mb: 1,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}
                  >
                    RFP Category
                  </Typography>
                  <Select
                    name="category_id"
                    value={formValues.category_id || ''}
                    onChange={(e) => {
                      handleChange(e);
                      setFieldTouched('category_id', true);
                    }}
                    onBlur={handleBlur}
                    options={categoryOptions}
                    error={touched.category_id && !!errors.category_id}
                    helperText={
                      categoriesLoading
                        ? 'Loading categories...'
                        : categoriesError
                        ? 'Failed to load categories'
                        : categoryOptions.length === 0
                        ? 'No categories available'
                        : touched.category_id && errors.category_id
                        ? String(errors.category_id)
                        : undefined
                    }
                    fullWidth
                    disabled={!isSuperAdmin || categoriesLoading || categoryOptions.length === 0}
                    displayEmpty
                    renderValue={(selected) => {
                      if (!selected) {
                        return <span style={{ color: '#94a3b8', fontWeight: 500 }}>Select category...</span>;
                      }
                      const option = categoryOptions.find(opt => opt.value === selected);
                      return option?.label || '';
                    }}
                    FormHelperTextProps={{
                      sx: {
                        color: '#ef4444',
                        fontWeight: 500,
                      },
                    }}
                    sx={{
                      '& .MuiInputBase-root': {
                        bgcolor: 'white',
                        borderRadius: '12px',
                        fontSize: '0.95rem',
                        '& fieldset': {
                          borderColor: '#e2e8f0',
                          borderWidth: '2px',
                        },
                        '&:hover fieldset': {
                          borderColor: '#cbd5e1',
                        },
                        '&.Mui-focused fieldset': {
                          borderColor: '#667eea',
                          borderWidth: '2px',
                          boxShadow: '0 0 0 4px rgba(102, 126, 234, 0.1)',
                        },
                      },
                      '& .MuiInputBase-input': {
                        color: '#1e293b',
                        fontWeight: 500,
                        py: 1.5,
                      },
                      '& .MuiSvgIcon-root': {
                        color: '#64748b',
                      },
                    }}
                  />
                </Box>
              </Box>

              {/* Project Description - Full Width */}
              <Box sx={{ mt: 3 }}>
                <Typography
                  sx={{
                    color: '#475569',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    mb: 1,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  Project Description
                </Typography>
                <TextField
                  name="description"
                  value={formValues.description}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  error={touched.description && !!errors.description}
                  helperText={touched.description && errors.description ? String(errors.description) : undefined}
                  multiline
                  rows={4}
                  fullWidth
                  placeholder="Provide a detailed description of the project..."
                  disabled={!isSuperAdmin}
                  InputProps={{ readOnly: !isSuperAdmin }}
                  sx={{
                    '& .MuiInputBase-root': {
                      bgcolor: 'white',
                      borderRadius: '12px',
                      fontSize: '0.95rem',
                      '& fieldset': {
                        borderColor: '#e2e8f0',
                        borderWidth: '2px',
                      },
                      '&:hover fieldset': {
                        borderColor: '#cbd5e1',
                      },
                      '&.Mui-focused fieldset': {
                        borderColor: '#667eea',
                        borderWidth: '2px',
                        boxShadow: '0 0 0 4px rgba(102, 126, 234, 0.1)',
                      },
                    },
                    '& .MuiInputBase-input': {
                      color: '#1e293b',
                      fontWeight: 500,
                      lineHeight: 1.6,
                      '&::placeholder': {
                        color: '#94a3b8',
                        opacity: 1,
                      },
                    },
                    '& .MuiFormHelperText-root': {
                      color: '#ef4444',
                      fontWeight: 500,
                    },
                  }}
                />
              </Box>
            </Box>

            {/* Team Members Section - Separate Card */}
            <Box
              sx={{
                background: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)',
                borderRadius: '16px',
                p: 4,
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 16px rgba(102, 126, 234, 0.08)',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mr: 2,
                  }}
                >
                  <Typography sx={{ fontSize: '1.5rem' }}>👥</Typography>
                </Box>
                <Box>
                  <Typography
                    sx={{
                      fontSize: '1.25rem',
                      fontWeight: 700,
                      color: '#1e293b',
                      letterSpacing: '-0.02em',
                    }}
                  >
                    Team Members
                  </Typography>
                  <Typography sx={{ fontSize: '0.875rem', color: '#64748b' }}>
                    Add people to collaborate on this project
                  </Typography>
                </Box>
              </Box>

              {/* Add Member Form - Modern Card Style */}
              <Box
                sx={{
                  bgcolor: 'white',
                  borderRadius: '12px',
                  p: 3,
                  mb: 3,
                  border: '2px dashed #e2e8f0',
                }}
              >
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr auto' },
                    gap: 2,
                    alignItems: 'start',
                  }}
                >
                  {/* User Search Autocomplete */}
                  <Box>
                    <Typography
                      sx={{
                        color: '#475569',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        mb: 0.75,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                      }}
                    >
                      Email Address
                    </Typography>
                    <MuiAutocomplete
                      freeSolo
                      options={userOptions}
                      value={selectedUserEmail ? userOptions.find(opt => opt.value === selectedUserEmail) || selectedUserEmail : null}
                      inputValue={userSearchQuery}
                      onInputChange={(_event, newInputValue) => {
                        setUserSearchQuery(newInputValue);
                      }}
                      onChange={(_event, newValue) => {
                        if (typeof newValue === 'string') {
                          setSelectedUserEmail(newValue);
                          const foundUser = searchUsers.find((u) => u.email === newValue);
                          if (foundUser) {
                            setSelectedUserRole(mapApiRoleToUserRole(foundUser.role));
                          }
                        } else if (newValue && typeof newValue === 'object') {
                          const option = newValue as typeof userOptions[0];
                          if ('value' in option) {
                            const optionValue = option.value as string;
                            setSelectedUserEmail(optionValue);
                            if ('role' in option) {
                              setSelectedUserRole(option.role as UserRole);
                            } else {
                              const foundUser = searchUsers.find((u) => u.email === optionValue);
                              if (foundUser) {
                                setSelectedUserRole(mapApiRoleToUserRole(foundUser.role));
                              }
                            }
                          }
                        } else {
                          setSelectedUserEmail('');
                        }
                      }}
                      loading={usersLoading}
                      getOptionLabel={(option) => {
                        if (typeof option === 'string') {
                          return option;
                        }
                        return option.label || '';
                      }}
                      isOptionEqualToValue={(option, value) => {
                        if (typeof option === 'string' || typeof value === 'string') {
                          return option === value;
                        }
                        return option.value === value.value;
                      }}
                      renderInput={(params: AutocompleteRenderInputParams) => (
                        <TextField
                          {...params}
                          placeholder="user@example.com"
                          fullWidth
                          disabled={!isSuperAdmin}
                          InputProps={{ ...params.InputProps, readOnly: !isSuperAdmin }}
                          sx={{
                            '& .MuiInputBase-root': {
                              bgcolor: '#f8fafc',
                              borderRadius: '10px',
                              fontSize: '0.95rem',
                              '& fieldset': {
                                borderColor: 'transparent',
                              },
                              '&:hover': {
                                bgcolor: '#f1f5f9',
                              },
                              '&:hover fieldset': {
                                borderColor: 'transparent',
                              },
                              '&.Mui-focused': {
                                bgcolor: 'white',
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: '#667eea',
                                borderWidth: '2px',
                              },
                            },
                            '& .MuiInputBase-input': {
                              color: '#1e293b',
                              fontWeight: 500,
                              py: 1.25,
                              '&::placeholder': {
                                color: '#94a3b8',
                                opacity: 1,
                              },
                            },
                          }}
                        />
                      )}
                      fullWidth
                      disabled={!isSuperAdmin}
                      componentsProps={{
                        paper: {
                          sx: {
                            bgcolor: 'white',
                            color: '#1e293b',
                            borderRadius: '8px',
                            border: '1px solid #e2e8f0',
                            mt: 0.5,
                            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
                            '& .MuiAutocomplete-listbox': {
                              '& .MuiAutocomplete-option': {
                                color: '#1e293b',
                                '&:hover': {
                                  bgcolor: '#f1f5f9',
                                },
                                '&.Mui-focused': {
                                  bgcolor: '#f1f5f9',
                                },
                                '&[aria-selected="true"]': {
                                  bgcolor: '#e0e7ff',
                                  '&:hover': {
                                    bgcolor: '#c7d2fe',
                                  },
                                },
                              },
                            },
                            '& .MuiAutocomplete-noOptions': {
                              color: '#64748b',
                            },
                          },
                        },
                      }}
                    />
                  </Box>

                  {/* Role Select */}
                  <Box>
                    <Typography
                      sx={{
                        color: '#475569',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        mb: 0.75,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                      }}
                    >
                      Role
                    </Typography>
                    <Select
                      label="Select Role"
                      value={selectedUserRole}
                      onChange={(e) => {
                        setSelectedUserRole(e.target.value as UserRole);
                      }}
                      options={userRoleOptions}
                      fullWidth
                      disabled={!isSuperAdmin}
                      displayEmpty
                      renderValue={(selected) => {
                        if (!selected) {
                          return <span style={{ color: '#94a3b8' }}>Select role...</span>;
                        }
                        return selected;
                      }}
                      sx={{
                        '& .MuiInputBase-root': {
                          bgcolor: '#f8fafc',
                          borderRadius: '10px',
                          fontSize: '0.95rem',
                          '& fieldset': {
                            borderColor: 'transparent',
                          },
                          '&:hover': {
                            bgcolor: '#f1f5f9',
                          },
                          '&:hover fieldset': {
                            borderColor: 'transparent',
                          },
                          '&.Mui-focused': {
                            bgcolor: 'white',
                          },
                          '&.Mui-focused fieldset': {
                            borderColor: '#667eea',
                            borderWidth: '2px',
                          },
                        },
                        '& .MuiInputBase-input': {
                          color: '#1e293b',
                          fontWeight: 500,
                          py: 1.25,
                        },
                        '& .MuiSvgIcon-root': {
                          color: '#64748b',
                        },
                      }}
                      InputLabelProps={{
                        sx: {
                          color: '#1e293b',
                          '&.Mui-focused': {
                            color: '#667eea',
                          },
                        },
                      }}
                    />
                  </Box>

                  {/* Add Member Button */}
                  <Box sx={{ display: 'flex', alignItems: 'flex-end' }}>
                    <Button
                      variant="contained"
                      onClick={handleAddUser}
                      type="button"
                      disabled={!isSuperAdmin}
                      sx={{
                        width: { xs: '100%', sm: 56 },
                        height: 56,
                        minWidth: 56,
                        borderRadius: '10px',
                        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                        color: 'white',
                        boxShadow: '0 4px 12px rgba(102, 126, 234, 0.3)',
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                        '&:hover': {
                          background: 'linear-gradient(135deg, #764ba2 0%, #667eea 100%)',
                          boxShadow: '0 8px 20px rgba(102, 126, 234, 0.4)',
                          transform: 'translateY(-2px)',
                        },
                        '&:disabled': {
                          background: '#cbd5e1',
                          color: 'white',
                        },
                      }}
                    >
                      <AddIcon sx={{ fontSize: 24 }} />
                    </Button>
                  </Box>
                </Box>
              </Box>

              {/* Team Members List - Modern Cards */}
              {(formValues.users || []).length > 0 ? (
                <Box>
                  <Typography
                    sx={{
                      color: '#475569',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      mb: 2,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}
                  >
                    Team Members ({formValues.users.length})
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                    {formValues.users.map((user, index) => (
                      <Box
                        key={index}
                        sx={{
                          position: 'relative',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 2,
                          p: 2.5,
                          borderRadius: '12px',
                          bgcolor: 'white',
                          border: '2px solid #f1f5f9',
                          transition: 'all 0.2s ease',
                          '&:hover': {
                            borderColor: '#e0e7ff',
                            boxShadow: '0 4px 12px rgba(102, 126, 234, 0.12)',
                            transform: 'translateY(-2px)',
                          },
                        }}
                      >
                        {/* Avatar */}
                        <Box
                          sx={{
                            width: 48,
                            height: 48,
                            borderRadius: '12px',
                            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Typography
                            sx={{
                              color: 'white',
                              fontWeight: 700,
                              fontSize: '1.125rem',
                            }}
                          >
                            {user.email?.charAt(0).toUpperCase()}
                          </Typography>
                        </Box>

                        {/* User Info */}
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography
                            sx={{
                              fontWeight: 600,
                              color: '#1e293b',
                              fontSize: '0.9375rem',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              mb: 0.25,
                            }}
                          >
                            {user.email}
                          </Typography>
                          <Box
                            sx={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              px: 1.5,
                              py: 0.5,
                              borderRadius: '6px',
                              bgcolor: user.role === UserRole.RFP_MANAGER ? '#fef3c7' : '#dbeafe',
                              border: `1px solid ${user.role === UserRole.RFP_MANAGER ? '#fbbf24' : '#60a5fa'}`,
                            }}
                          >
                            <Typography
                              sx={{
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                color: user.role === UserRole.RFP_MANAGER ? '#92400e' : '#1e40af',
                                textTransform: 'uppercase',
                                letterSpacing: '0.025em',
                              }}
                            >
                              {user.role === UserRole.RFP_MANAGER ? '👑 Manager' : '👤 Member'}
                            </Typography>
                          </Box>
                        </Box>

                        {/* Delete button */}
                        <IconButton
                          onClick={() => handleRemoveUser(index)}
                          disabled={!isSuperAdmin}
                          sx={{
                            bgcolor: '#fee2e2',
                            color: '#ef4444',
                            width: 36,
                            height: 36,
                            '&:hover': {
                              bgcolor: '#fecaca',
                              transform: 'scale(1.1)',
                            },
                            '&:disabled': {
                              bgcolor: '#f1f5f9',
                              color: '#cbd5e1',
                            },
                            transition: 'all 0.2s ease',
                          }}
                        >
                          <DeleteIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                      </Box>
                    ))}
                  </Box>
                </Box>
              ) : (
                <Box
                  sx={{
                    textAlign: 'center',
                    py: 4,
                    px: 3,
                    borderRadius: '12px',
                    border: '2px dashed #e2e8f0',
                    bgcolor: '#f8fafc',
                  }}
                >
                  <Typography sx={{ fontSize: '2rem', mb: 1 }}>👥</Typography>
                  <Typography sx={{ color: '#64748b', fontSize: '0.875rem', fontWeight: 500 }}>
                    No team members added yet
                  </Typography>
                  <Typography sx={{ color: '#94a3b8', fontSize: '0.8125rem', mt: 0.5 }}>
                    Add members to collaborate on this project
                  </Typography>
                </Box>
              )}
            </Box>
          </Form>
        );
      }}
    </Formik>
  );
};

export default ProjectDetailsStep;
