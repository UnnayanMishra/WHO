/**
 * Project Create Form Component
 * Form for creating new RFP projects with validation
 */
import React, { useState } from 'react';
import { Box, Typography, IconButton } from '@mui/material';
import { Formik, Form, FieldArray } from 'formik';
import * as Yup from 'yup';
import { TextField, Button, DatePicker, Select } from '@components/wrappers';
import {
  ProjectFormValues,
  UserRole,
} from '../../types/project.types';
import { UserSearchAutocomplete } from '../UserSearchAutocomplete';
import { useFetchProject } from '../../hooks/useProjects';
import { useActiveCategories } from '../../hooks/useProjects';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';

/**
 * Props for ProjectCreateForm component
 */
interface ProjectCreateFormProps {
  /**
   * Handler for form submission
   */
  onSubmit: (values: ProjectFormValues) => void;
  /**
   * Handler for form cancellation
   */
  onCancel: () => void;
  /**
   * Whether the form is in loading state
   */
  loading?: boolean;
  /**
   * Project ID for edit mode (if provided, form will be in edit mode)
   */
  projectId?: string | null;
}

/**
 * Validation schema for project creation form
 */
const validationSchema = Yup.object({
  projectName: Yup.string().required('Project Name is required'),
  description: Yup.string(),
  dueDate: Yup.date()
    .required('Due Date is required')
    .test('not-past', 'Due Date cannot be in the past', function (value) {
      if (!value) return false;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const selectedDate = new Date(value);
      selectedDate.setHours(0, 0, 0, 0);
      return selectedDate >= today;
    })
    .nullable(),
  category_id: Yup.string()
    .required('RFP Type is required'),
  users: Yup.array()
    .of(
      Yup.object({
        email: Yup.string().email('Invalid email address').required('Email is required'),
        role: Yup.string()
          .oneOf(Object.values(UserRole), 'Invalid role')
          .required('Role is required'),
      })
    )
    .min(1, 'At least one user is required')
    .required('Users are required'),
});

/**
 * Initial form values
 */
/**
 * Initial form values
 */
const initialValues: ProjectFormValues = {
  projectName: '',
  description: '',
  dueDate: null,
  category_id: '',
  users: [{ email: '', role: UserRole.RFP_MANAGER }],
};

/**
 * User Role options for dropdown
 */
const userRoleOptions = Object.values(UserRole).map((role) => ({
  value: role,
  label: role,
}));

/**
 * Project Create Form Component
 * Handles project creation with full validation
 * @param props - Component props
 * @returns JSX Element
 */
export const ProjectCreateForm: React.FC<ProjectCreateFormProps> = ({
  onSubmit,
  onCancel,
  loading = false,
  projectId = null,
}) => {
  // State to track search queries for each user field
  const [searchQueries, setSearchQueries] = useState<{ [key: number]: string }>({});

  // Fetch project details if in edit mode
  const { data: projectData, isLoading: isLoadingProject } = useFetchProject(projectId);
  
  // Fetch active categories
  const { data: categories = [], isLoading: categoriesLoading } = useActiveCategories();

  // Transform categories to options
  const categoryOptions = React.useMemo(() => {
    if (!categories || !Array.isArray(categories) || categories.length === 0) {
      return [];
    }
    
    const options = categories
      .filter((category) => category && category.id && category.name)
      .map((category) => ({
        value: category.id,
        label: category.name,
      }));
    
    return options;
  }, [categories]);

  // Determine if we're in edit mode
  const isEditMode = !!projectId;

  // Get initial values based on mode
  const getFormInitialValues = (): ProjectFormValues => {
    if (isEditMode && projectData) {
      // Map API response to form values
      const apiProject = projectData as any;
      return {
        projectName: apiProject.name || apiProject.projectName || '',
        description: apiProject.description || '',
        dueDate: apiProject.due_date 
          ? new Date(apiProject.due_date) 
          : apiProject.dueDate 
          ? new Date(apiProject.dueDate) 
          : null,
        category_id: apiProject.category?.id || apiProject.category_id || '',
        users: (apiProject.members && Array.isArray(apiProject.members) && apiProject.members.length > 0)
          ? apiProject.members.map((member: any) => ({
              email: member.email || '',
              role: member.project_role === 'rfp_manager' || member.project_role === 'PROJECT_MANAGER'
                ? UserRole.RFP_MANAGER
                : UserRole.PANEL_MEMBER,
              user_id: member.user_id || member.id,
            }))
          : [{ email: '', role: UserRole.RFP_MANAGER }],
      };
    }
    return initialValues;
  };
  

  /**
   * Handles form submission
   * Converts form values to API request format
   */
  const handleSubmit = (values: ProjectFormValues) => {
    if (!values.dueDate) {
      return;
    }

    const submitData: ProjectFormValues = {
      ...values,
      dueDate: values.dueDate,
    };

    onSubmit(submitData);
  };

  // Show loading state while fetching project data in edit mode
  if (isEditMode && isLoadingProject) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 4 }}>
        <Typography>Loading project details...</Typography>
      </Box>
    );
  }

  return (
    <Formik
      initialValues={isEditMode && projectData ? getFormInitialValues() : initialValues}
      validationSchema={validationSchema}
      onSubmit={handleSubmit}
      validateOnChange={true}
      validateOnBlur={true}
      enableReinitialize={isEditMode}
    >
      {({
        values,
        errors,
        touched,
        handleChange,
        handleBlur,
        setFieldValue,
        setFieldTouched,
      }) => {
        /**
         * Minimum date for date picker (today)
         */
        const minDate = new Date();
        minDate.setHours(0, 0, 0, 0);

        /**
         * Check if all required fields are valid
         */
        const isFormValid = () => {
          // Check project name
          if (!values.projectName || values.projectName.trim() === '' || errors.projectName) {
            return false;
          }

          // Check due date
          if (!values.dueDate || errors.dueDate) {
            return false;
          }

          // Check RFP type (category_id)
          if (!values.category_id || values.category_id === '' || errors.category_id) {
            return false;
          }

          // Check users array
          if (!values.users || values.users.length === 0 || errors.users) {
            return false;
          }

          // Check each user has valid email and role
          const validUsers = values.users.filter((user) => {
            const email = user.email?.trim() || '';
            return email !== '' && user.role && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
          });
          if (validUsers.length === 0) {
            return false;
          }

          // Check for user-specific errors
          if (errors.users && Array.isArray(errors.users)) {
            const hasUserErrors = errors.users.some(
              (userError: any) => userError && (userError.email || userError.role)
            );
            if (hasUserErrors) {
              return false;
            }
          }

          return true;
        };

        /**
         * Check if form can be submitted
         */
        const canSubmit = isFormValid() && !loading;

        return (
          <Form>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {/* Project Name - Mandatory */}
              <TextField
                name="projectName"
                label="Project Name"
                variant="outlined"
                value={values.projectName}
                onChange={handleChange}
                onBlur={handleBlur}
                error={touched.projectName && !!errors.projectName}
                helperText={touched.projectName && errors.projectName}
                required
                fullWidth
              />

              {/* Description - Optional */}
              <TextField
                name="description"
                label="Description"
                value={values.description}
                onChange={handleChange}
                onBlur={handleBlur}
                error={touched.description && !!errors.description}
                helperText={touched.description && errors.description}
                multiline
                rows={4}
                fullWidth
              />

              {/* Due Date - Mandatory */}
              <DatePicker
                label="Due Date"
                value={values.dueDate}
                onChange={(date) => {
                  setFieldValue('dueDate', date);
                  setFieldTouched('dueDate', true);
                }}
                error={touched.dueDate && !!errors.dueDate}
                helperText={touched.dueDate && errors.dueDate ? String(errors.dueDate) : undefined}
                minDate={minDate}
                fullWidth
              />

              {/* RFP Type (Category) - Mandatory */}
              <Select
                name="category_id"
                label="RFP Type"
                value={values.category_id || ''}
                onChange={(e) => {
                  handleChange(e);
                  setFieldTouched('category_id', true);
                }}
                onBlur={handleBlur}
                options={categoryOptions}
                error={touched.category_id && !!errors.category_id}
                helperText={
                  touched.category_id && errors.category_id
                    ? String(errors.category_id)
                    : categoriesLoading
                    ? 'Loading categories...'
                    : categoryOptions.length === 0 && !categoriesLoading
                    ? 'No categories available'
                    : ''
                }
                required
                disabled={categoriesLoading || categoryOptions.length === 0}
                fullWidth
              />

              {/* Users Having Access - Mandatory */}
              <Box>
                <Typography variant="subtitle2" gutterBottom sx={{ mb: 1 }}>
                  Users Having Access <span style={{ color: 'red' }}>*</span>
                </Typography>
                <FieldArray name="users">
                  {({ push, remove }) => (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {values.users.map((user, index) => (
                        <Box
                          key={index}
                          sx={{
                            display: 'flex',
                            gap: 2,
                            alignItems: 'flex-start',
                            p: 2,
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: 1,
                          }}
                        >
                          <Box sx={{ flex: 2 }}>
                            <UserSearchAutocomplete
                              index={index}
                              value={user.email}
                              searchQuery={searchQueries[index] !== undefined ? searchQueries[index] : user.email}
                              onSearchChange={(query) => {
                                setSearchQueries((prev) => ({ ...prev, [index]: query }));
                              }}
                              onChange={(email, userId) => {
                                setFieldValue(`users.${index}.email`, email);
                                if (userId) {
                                  setFieldValue(`users.${index}.user_id`, userId);
                                }
                                setFieldTouched(`users.${index}.email`, true);
                                // Clear search query when a selection is made
                                if (email) {
                                  setSearchQueries((prev) => ({ ...prev, [index]: email }));
                                }
                              }}
                              onBlur={handleBlur}
                              error={
                                touched.users &&
                                touched.users[index] &&
                                !!(errors.users as any)?.[index]?.email
                              }
                              helperText={
                                touched.users &&
                                touched.users[index] &&
                                (errors.users as any)?.[index]?.email
                              }
                            />
                          </Box>
                          <Box sx={{ flex: 1, minWidth: 180 }}>
                            <Select
                              name={`users.${index}.role`}
                              label="User Role"
                              value={user.role}
                              onChange={(e) => {
                                handleChange(e);
                                setFieldTouched(`users.${index}.role`, true);
                              }}
                              onBlur={handleBlur}
                              options={userRoleOptions}
                              error={
                                touched.users &&
                                touched.users[index] &&
                                !!(errors.users as any)?.[index]?.role
                              }
                              helperText={
                                touched.users &&
                                touched.users[index] &&
                                (errors.users as any)?.[index]?.role
                              }
                              required
                              fullWidth
                            />
                          </Box>
                          <IconButton
                            onClick={() => {
                              // Remove the user from the form
                              remove(index);
                            }}
                            disabled={values.users.length === 1}
                            color="error"
                            sx={{ mt: 1 }}
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Box>
                      ))}
                      <Button
                        variant="outlined"
                        startIcon={<AddIcon />}
                        onClick={() => {
                          push({ email: '', role: UserRole.PANEL_MEMBER });
                          // Initialize search query for the new user
                          const newIndex = values.users.length;
                          setSearchQueries((prev) => ({ ...prev, [newIndex]: '' }));
                        }}
                        type="button"
                      >
                        Add User
                      </Button>
                    </Box>
                  )}
                </FieldArray>
                {touched.users && errors.users && typeof errors.users === 'string' && (
                  <Typography variant="caption" color="error" sx={{ mt: 0.5, display: 'block' }}>
                    {errors.users}
                  </Typography>
                )}
              </Box>

              {/* Form Actions */}
              <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 2 }}>
                <Button variant="outlined" onClick={onCancel} disabled={loading} type="button">
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  loading={loading}
                  disabled={!canSubmit}
                  sx={{
                    bgcolor: '#284375',
                    color: 'white',
                    '&:hover': {
                      bgcolor: '#1e3358',
                    },
                    '&:disabled': {
                      bgcolor: 'rgba(0, 0, 0, 0.12)',
                      color: 'rgba(0, 0, 0, 0.26)',
                    },
                    textTransform: 'none',
                  }}
                >
                  {isEditMode ? 'Update' : 'Create Project'}
                </Button>
              </Box>
            </Box>
          </Form>
        );
      }}
    </Formik>
  );
};

export default ProjectCreateForm;
