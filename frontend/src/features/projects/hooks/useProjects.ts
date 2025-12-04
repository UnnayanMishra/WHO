/**
 * Project management hooks
 * Custom React Query hooks for project CRUD operations
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectService, Category, User } from '../services/project.service';
import {
  Project,
  CreateProjectRequest,
  UpdateProjectRequest,
  ProjectStatus,
} from '../types/project.types';
import { useNotification } from '@hooks/useNotification';

/**
 * React Query keys for project-related queries
 */
export const projectQueryKeys = {
  /**
   * Query key for all projects
   */
  all: ['projects'] as const,
  /**
   * Query key for project lists
   */
  lists: () => [...projectQueryKeys.all, 'list'] as const,
  /**
   * Query key for a specific project
   * @param id - Project ID
   */
  detail: (id: string) => [...projectQueryKeys.all, 'detail', id] as const,
  /**
   * Query key for active categories
   */
  categories: () => [...projectQueryKeys.all, 'categories', 'active'] as const,
  /**
   * Query key for users list
   * @param searchQuery - Optional search query
   * @param role - Optional role filter
   */
  users: (searchQuery?: string, role?: string) =>
    [...projectQueryKeys.all, 'users', searchQuery || 'all', role || 'all'] as const,
};

/**
 * Hook to fetch all projects with pagination and filters
 * Projects are sorted by creation date (newest first)
 * @param params - Optional pagination, sorting, and filter parameters
 * @returns React Query result with projects array and total count
 */
export const useFetchProjects = (params?: {
  page?: number;
  page_size?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  search?: string;
  status?: string;
  category_id?: string;
}) => {
  return useQuery<{ projects: Project[]; total: number }, Error>({
    queryKey: [...projectQueryKeys.lists(), params],
    queryFn: async () => {
      try {
        return await projectService.getAllProjects(params);
      } catch (error: any) {
        // Handle network errors
        if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
          throw new Error(
            'Network error: Unable to connect to the server. Please check your connection.'
          );
        }
        // Handle API errors
        if (error.response) {
          throw new Error(error.response.data?.message || 'Failed to fetch projects');
        }
        throw new Error(error.message || 'An unexpected error occurred');
      }
    },
    staleTime: 2 * 60 * 1000, // 2 minutes
    retry: (failureCount, error) => {
      // Don't retry on network errors
      if (error.message?.includes('Network error')) {
        return false;
      }
      return failureCount < 2;
    },
  });
};

/**
 * Hook to fetch a single project by ID
 * @param id - Project ID
 * @returns React Query result with project data
 */
export const useFetchProject = (id: string | null) => {
  return useQuery<Project>({
    queryKey: projectQueryKeys.detail(id || ''),
    queryFn: () => projectService.getProjectById(id!),
    enabled: !!id,
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
};

/**
 * Hook to create a new project
 * @returns Mutation object with create function
 */
export const useCreateProject = () => {
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useNotification();

  return useMutation<Project, Error, CreateProjectRequest>({
    mutationFn: async (data: CreateProjectRequest) => {
      try {
        return await projectService.createProject(data);
      } catch (error: any) {
        // Handle network errors
        if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
          throw new Error(
            'Network error: Unable to connect to the server. Please check your connection.'
          );
        }
        // Handle validation errors (400 Bad Request)
        if (error.response?.status === 400) {
          // Try to extract detailed error message
          const errorData = error.response.data;
          let errorMessage = 'Invalid project data. Please check all fields.';

          if (errorData?.message) {
            errorMessage = errorData.message;
          } else if (errorData?.error) {
            errorMessage = errorData.error;
          } else if (errorData?.errors && Array.isArray(errorData.errors)) {
            // Handle validation errors array
            errorMessage = errorData.errors.map((err: any) => err.message || err).join(', ');
          } else if (typeof errorData === 'string') {
            errorMessage = errorData;
          }

          throw new Error(errorMessage);
        }
        // Handle API errors
        if (error.response) {
          const errorData = error.response.data;
          const errorMessage = errorData?.message || errorData?.error || 'Failed to create project';
          throw new Error(errorMessage);
        }
        throw new Error(error.message || 'An unexpected error occurred');
      }
    },
    onSuccess: () => {
      // Invalidate and refetch projects list
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.lists() });
      showSuccess('Project created successfully');
    },
    onError: (error: Error) => {
      showError(error.message || 'Failed to create project');
    },
  });
};

/**
 * Hook to update an existing project
 * @returns Mutation object with update function
 */
export const useUpdateProject = () => {
  const queryClient = useQueryClient();
  const { showError } = useNotification();

  return useMutation<Project, Error, { id: string; data: UpdateProjectRequest }>({
    mutationFn: ({ id, data }) => projectService.updateProject(id, data),
    onSuccess: (updatedProject) => {
      // Invalidate both list and detail queries
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: projectQueryKeys.detail(updatedProject.id),
      });
      // Success notification handled by caller (Projects page)
    },
    onError: (error: Error) => {
      showError(error.message || 'Failed to update project');
    },
  });
};

/**
 * Hook to delete a project (soft delete)
 * @returns Mutation object with delete function
 */
export const useDeleteProject = () => {
  const queryClient = useQueryClient();
  const { showError } = useNotification();

  return useMutation<void, Error, string>({
    mutationFn: (id: string) => projectService.deleteProject(id),
    onSuccess: () => {
      // Invalidate projects list to refresh after deletion
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.lists() });
      // Success notification handled by caller (Projects page with modal)
    },
    onError: (error: Error) => {
      showError(error.message || 'Failed to delete project');
    },
  });
};

/**
 * Hook to update project status
 * This is used internally when status transitions occur
 * @returns Mutation object with status update function
 */
export const useProjectStatus = () => {
  const queryClient = useQueryClient();

  return useMutation<Project, Error, { id: string; status: ProjectStatus }>({
    mutationFn: ({ id, status }) =>
      projectService.updateProject(id, { status } as UpdateProjectRequest),
    onSuccess: (updatedProject) => {
      // Invalidate both list and detail queries
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: projectQueryKeys.detail(updatedProject.id),
      });
    },
    onError: (_error: Error) => {
      // Error handled silently
    },
  });
};

/**
 * Hook to fetch active categories for project creation
 * @returns React Query result with active categories array
 */
export const useActiveCategories = () => {
  return useQuery<Category[], Error>({
    queryKey: projectQueryKeys.categories(),
    queryFn: async () => {
      try {
        return await projectService.getActiveCategories();
      } catch (error: any) {
        // Handle network errors
        if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
          throw new Error(
            'Network error: Unable to connect to the server. Please check your connection.'
          );
        }
        // Handle API errors
        if (error.response) {
          throw new Error(error.response.data?.message || 'Failed to fetch categories');
        }
        throw new Error(error.message || 'An unexpected error occurred');
      }
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
};

/**
 * Hook to fetch all users with optional email search and role filter
 * @param searchQuery - Optional search query to filter users by email
 * @param role - Optional role to filter users (e.g., 'RFP_MANAGER', 'PANEL_MEMBER')
 * @param enabled - Whether the query should be enabled
 * @returns React Query result with users array
 */
export const useAllUsers = (searchQuery?: string, role?: string, enabled: boolean = true) => {
  return useQuery<User[], Error>({
    queryKey: projectQueryKeys.users(searchQuery, role),
    queryFn: async () => {
      try {
        return await projectService.getAllUsers(searchQuery, role);
      } catch (error: any) {
        // Handle network errors
        if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
          throw new Error(
            'Network error: Unable to connect to the server. Please check your connection.'
          );
        }
        // Handle API errors
        if (error.response) {
          throw new Error(error.response.data?.message || 'Failed to fetch users');
        }
        throw new Error(error.message || 'An unexpected error occurred');
      }
    },
    enabled,
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 5 * 60 * 1000, // 5 minutes
  });
};
