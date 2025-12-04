/**
 * Project Edit Form Component
 * Form for editing existing RFP projects with validation
 */
import React, { useState } from 'react';
import { Box, Typography, IconButton, Alert } from '@mui/material';
import { Formik, Form, FieldArray } from 'formik';
import * as Yup from 'yup';
import { TextField, Button, DatePicker, Select } from '@components/wrappers';
import {
  ProjectFormValues,
  UserRole,
  Project,
  ProjectStatus,
} from '../../types/project.types';
import { UserSearchAutocomplete } from '../UserSearchAutocomplete';
import { useActiveCategories } from '../../hooks/useProjects';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';

/**
 * Props for ProjectEditForm component
 */
interface ProjectEditFormProps {
  /**
   * Project data to edit
   */
  project: Project;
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
}

/**
 * Validation schema for project edit form
 */
const validationSchema = Yup.object({
  projectName: Yup.string().required('Project Name is required'),
  description: Yup.string(),
  dueDate: Yup.date()
    .required('Due Date is required')
    .min(new Date(), 'Due Date cannot be in the past')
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
 * User Role options for dropdown
 */
const userRoleOptions = Object.values(UserRole).map((role) => ({
  value: role,
  label: role,
}));

/**
 * Project Edit Form Component
 * Handles project editing with full validation
 * Editing is disabled when project status is Completed
 * @param props - Component props
 * @returns JSX Element
 */
export const ProjectEditForm: React.FC<ProjectEditFormProps> = ({
  project,
  onSubmit,
  onCancel,
  loading = false,
}) => {
  // State to track search queries for each user field
  const [searchQueries, setSearchQueries] = useState<{ [key: number]: string }>({});

  // Fetch active categories
  const { data: categories = [], isLoading: categoriesLoading, error: categoriesError } = useActiveCategories();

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
   * Whether editing is disabled (when status is Completed)
   */
  const isEditingDisabled = project.status === ProjectStatus.COMPLETED;

  /**
   * Initial form values populated from project data
   * Safely handles cases where users array might be undefined (e.g., from list endpoint)
   * Note: Project may have category_id field even if not in TypeScript interface
   */
  const initialValues: ProjectFormValues = {
    projectName: project.projectName,
    description: project.description || '',
    dueDate: project.dueDate ? new Date(project.dueDate) : null,
    category_id: (project as any).category_id || '',
    users: (project.users && Array.isArray(project.users) && project.users.length > 0)
      ? project.users
      : [{ email: '', role: UserRole.RFP_MANAGER }],
  };

  /**
   * Handles form submission
   * Converts form values to API request format
   */
  const handleSubmit = (values: ProjectFormValues) => {
    if (!values.dueDate) {
      return;
    }

    onSubmit(values);
  };

  return (
    <Formik
      initialValues={initialValues}
      validationSchema={validationSchema}
      onSubmit={handleSubmit}
      enableReinitialize
    >
      {({
        values,
        errors,
        touched,
        handleChange,
        handleBlur,
        setFieldValue,
        setFieldTouched,
        isValid,
        dirty,
      }) => {
        /**
         * Minimum date for date picker (today)
         */
        const minDate = new Date();
        minDate.setHours(0, 0, 0, 0);

        return (
          <Form>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {/* Alert when editing is disabled */}
              {isEditingDisabled && (
                <Alert severity="warning">
                  Editing is disabled for completed projects.
                </Alert>
              )}

              {/* Project Name */}
              <TextField
                name="projectName"
                label="Project Name"
                value={values.projectName}
                onChange={handleChange}
                onBlur={handleBlur}
                error={touched.projectName && !!errors.projectName}
                helperText={touched.projectName && errors.projectName}
                required
                disabled={isEditingDisabled}
                fullWidth
              />

              {/* Description */}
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
                disabled={isEditingDisabled}
                fullWidth
              />

              {/* Due Date */}
              <DatePicker
                label="Due Date"
                value={values.dueDate}
                onChange={(date) => setFieldValue('dueDate', date)}
                error={touched.dueDate && !!errors.dueDate}
                helperText={touched.dueDate && errors.dueDate ? String(errors.dueDate) : undefined}
                minDate={minDate}
                disabled={isEditingDisabled}
                fullWidth
              />

              {/* RFP Type */}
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
                    : categoriesError
                    ? 'Failed to load categories'
                    : categoriesLoading
                    ? 'Loading categories...'
                    : categoryOptions.length === 0 && !categoriesLoading
                    ? 'No categories available'
                    : undefined
                }
                required
                disabled={isEditingDisabled || categoriesLoading || categoryOptions.length === 0}
                fullWidth
              />

              {/* Users Having Access */}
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
                              disabled={isEditingDisabled}
                            />
                          </Box>
                          <Box sx={{ flex: 1, minWidth: 180 }}>
                            <Select
                              name={`users.${index}.role`}
                              label="User Role"
                              value={user.role}
                              onChange={handleChange}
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
                              disabled={isEditingDisabled}
                              fullWidth
                            />
                          </Box>
                          <IconButton
                            onClick={() => {
                              // Remove the user from the form
                              remove(index);
                            }}
                            disabled={values.users.length === 1 || isEditingDisabled}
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
                        disabled={isEditingDisabled}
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
                  disabled={!isValid || !dirty || loading || isEditingDisabled}
                >
                  Create
                </Button>
              </Box>
            </Box>
          </Form>
        );
      }}
    </Formik>
  );
};

export default ProjectEditForm;

