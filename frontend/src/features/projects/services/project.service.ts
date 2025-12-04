/**
 * Project service layer
 * Handles all API calls related to RFP projects
 * Extends BaseService for common CRUD operations
 */
import { BaseService } from '@services/base.service';
import { Project, CreateProjectRequest, CreateProjectApiRequest, UpdateProjectRequest, UserRole, ProjectMember } from '../types/project.types';
import { AxiosResponse } from 'axios';
import { axiosInstance } from '@core/config/axios.config';
import { ApiResponse } from '@core/types';
import { useAuthStore } from '@store/auth.store';

/**
 * Category interface for API response
 */
export interface Category {
  id: string;
  name: string;
  description: string | null;
  status: 'active' | 'inactive';
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  project_count: number;
}

/**
 * User interface for API response
 */
export interface User {
  id: string;
  email: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  azure_ad_object_id?: string;
  created_at?: string;
  created_by?: string;
  is_email_verified?: boolean;
  last_login_at?: string;
  role?: string;
  status?: string;
  updated_at?: string;
  updated_by?: string;
}

/**
 * Project service class
 * Provides methods for project CRUD operations
 */
class ProjectService extends BaseService<Project> {
  /**
   * Creates a new project service instance
   */
  constructor() {
    super('/projects');
  }

  /**
   * Fetches all projects for the current user (RFP Manager)
   * Projects are sorted by creation date (newest first)
   * Handles multiple API response structures
   * @param params - Optional pagination, sorting, and filter parameters
   * @returns Promise with object containing projects array and total count
   */
  async getAllProjects(params?: {
    page?: number;
    page_size?: number;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
    search?: string;
    status?: string;
    category_id?: string;
  }): Promise<{ projects: Project[]; total: number }> {
    try {
      // Build query parameters
      const queryParams = new URLSearchParams();
      if (params?.page !== undefined) {
        queryParams.append('page', String(params.page));
      }
      if (params?.page_size !== undefined) {
        queryParams.append('page_size', String(params.page_size));
      }
      if (params?.sort_by) {
        queryParams.append('sort_by', params.sort_by);
      }
      if (params?.sort_order) {
        queryParams.append('sort_order', params.sort_order);
      }
      if (params?.search && params.search.trim()) {
        queryParams.append('search', params.search.trim());
      }
      if (params?.status && params.status !== 'All') {
        queryParams.append('status', params.status);
      }
      if (params?.category_id && params.category_id !== 'All') {
        queryParams.append('category_id', params.category_id);
      }
      
      const queryString = queryParams.toString();
      const url = `/list_projects${queryString ? `?${queryString}` : ''}`;
      
      const response = await axiosInstance.get(url);
      
      let projects: Project[] = [];
      let total = 0;
      
      // Case 1: Direct response structure with projects property
      // response.data = { projects: [...], total, page, page_size }
      if (response?.data?.projects && Array.isArray(response.data.projects)) {
        projects = response.data.projects;
        total = response.data.total || response.data.total_count || projects.length;
      }
      // Case 2: Direct response structure with items property
      // response.data = { items: [...], total, page, page_size }
      else if (response?.data?.items && Array.isArray(response.data.items)) {
        projects = response.data.items;
        total = response.data.total || response.data.total_count || projects.length;
      }
      // Case 3: Wrapped in ApiResponse structure with projects property
      // response.data = { data: { projects: [...], total }, message, success, statusCode }
      else if (response?.data?.data?.projects && Array.isArray(response.data.data.projects)) {
        projects = response.data.data.projects;
        total = response.data.data.total || response.data.data.total_count || projects.length;
      }
      // Case 4: Wrapped in ApiResponse structure with items property
      // response.data = { data: { items: [...], total }, message, success, statusCode }
      else if (response?.data?.data?.items && Array.isArray(response.data.data.items)) {
        projects = response.data.data.items;
        total = response.data.data.total || response.data.data.total_count || projects.length;
      }
      // Case 5: response.data.data is directly the projects array
      // response.data = { data: [...] }
      else if (Array.isArray(response.data?.data)) {
        projects = response.data.data;
        total = response.data.total || response.data.total_count || projects.length;
      }
      // Case 6: response.data is directly the projects array
      else if (Array.isArray(response.data)) {
        projects = response.data;
        total = projects.length;
      }
      // Case 7: Try to find projects/items in nested object structure
      else if (response?.data?.data && typeof response.data.data === 'object') {
        // Try to find any array property that might be projects
        const dataObj = response.data.data;
        const arrayKeys = Object.keys(dataObj).filter(key => Array.isArray(dataObj[key]));
        if (arrayKeys.length > 0 && arrayKeys[0]) {
          projects = dataObj[arrayKeys[0]];
          total = dataObj.total || dataObj.total_count || projects.length;
        }
      }
      
      return { projects, total };
    } catch (error: any) {
      // Error handled by React Query
      throw error;
    }
  }

  /**
   * Fetches a single project by ID
   * @param id - Project unique identifier
   * @returns Promise with the project
   */
  async getProjectById(id: string): Promise<Project> {
    const response: AxiosResponse<Project> =
      await axiosInstance.get(`/get_project/${id}`);
    // API response structure: response.data contains the project object directly
    return response.data;
  }

  /**
   * Maps UserRole enum to API project_role format
   * @param role - UserRole enum value
   * @returns API project_role string
   */
  private mapRoleToApiFormat(role: UserRole): 'rfp_manager' | 'panel_member' {
    switch (role) {
      case UserRole.RFP_MANAGER:
        return 'rfp_manager';
      case UserRole.PANEL_MEMBER:
        return 'panel_member';
      default:
        return 'panel_member';
    }
  }

  /**
   * Creates a new project
   * @param data - Project creation data
   * @returns Promise with the created project
   */
  async createProject(data: CreateProjectRequest): Promise<Project> {
    // Validate required fields
    if (!data.projectName || !data.projectName.trim()) {
      throw new Error('Project name is required');
    }

    if (!data.dueDate) {
      throw new Error('Due date is required');
    }

    // Validate category_id
    if (!data.category_id || !data.category_id.trim()) {
      throw new Error('Category ID is required');
    }

    // Format due date to YYYY-MM-DD format
    const dueDate = new Date(data.dueDate);
    if (isNaN(dueDate.getTime())) {
      throw new Error('Invalid due date');
    }
    const formattedDueDate = dueDate.toISOString().split('T')[0];

    const categoryId = data.category_id.trim();

    // Filter out empty users and transform to API format
    const validUsers = (data.users || []).filter(
      (user) => user.email && user.email.trim() !== '' && user.role
    );

    // Transform users to members array with API format
    // Each member object contains: { email: string, project_role: 'rfp_manager' | 'panel_member' }
    const members: ProjectMember[] = validUsers.map((user) => ({
      email: user.email.trim(),
      project_role: this.mapRoleToApiFormat(user.role),
    }));

    // If no users provided, add current user as RFP Manager
    if (members.length === 0) {
      const authStore = useAuthStore.getState();
      const currentUserEmail = authStore.user?.email;
      if (currentUserEmail) {
        members.push({
          email: currentUserEmail,
          project_role: 'rfp_manager',
        });
      } else {
        throw new Error('No users assigned and current user email not available');
      }
    }

    // Ensure at least one member is an RFP Manager
    const hasRfpManager = members.some((member) => member.project_role === 'rfp_manager');
    if (!hasRfpManager) {
      // If no RFP Manager found, make the first member an RFP Manager
      if (members.length > 0) {
        members[0].project_role = 'rfp_manager';
      }
    }

    // Handle description - use empty string if not provided (API might require it)
    const description = data.description?.trim() || '';

    // Transform to API schema
    // Expected format:
    // {
    //   category_id: string,
    //   description: string,
    //   due_date: string (YYYY-MM-DD),
    //   name: string,
    //   members: [
    //     { email: string, project_role: 'rfp_manager' | 'panel_member' },
    //     ...
    //   ]
    // }
    const apiPayload: CreateProjectApiRequest = {
      category_id: categoryId,
      description: description,
      due_date: formattedDueDate,
      name: data.projectName.trim(),
      members: members, // Array of member objects with email and project_role
    };

    // Use the API endpoint /api/v1/create_project
    try {
      const response: AxiosResponse<ApiResponse<Project> | Project> = await axiosInstance.post(
        '/create_project',
        apiPayload
      );
      
      // Handle different response structures
      // Case 1: Wrapped in ApiResponse { data: Project }
      if (response.data && typeof response.data === 'object' && 'data' in response.data) {
        return (response.data as ApiResponse<Project>).data;
      }
      // Case 2: Direct project object
      return response.data as Project;
    } catch (error: any) {
      throw error;
    }
  }

  /**
   * Updates an existing project
   * @param id - Project unique identifier
   * @param data - Project update data
   * @returns Promise with the updated project
   */
  async updateProject(id: string, data: UpdateProjectRequest): Promise<Project> {
    // Format due date to YYYY-MM-DD format
    let formattedDueDate: string | undefined;
    if (data.dueDate) {
      const dueDate = new Date(data.dueDate);
      if (!isNaN(dueDate.getTime())) {
        formattedDueDate = dueDate.toISOString().split('T')[0];
      }
    }

    // Transform users to members array with API format
    const members = (data.users || []).map((user) => ({
      email: user.email.trim(),
      project_role: this.mapRoleToApiFormat(user.role),
    }));

    // Build request body matching API format
    const requestBody: any = {
      name: data.projectName?.trim(),
      description: data.description?.trim(),
      due_date: formattedDueDate,
      category_id: data.category_id,
      members: members,
    };

    // Remove undefined fields
    Object.keys(requestBody).forEach((key) => {
      if (requestBody[key] === undefined) {
        delete requestBody[key];
      }
    });

    const response: AxiosResponse<Project> =
      await axiosInstance.put(`/update_project/${id}`, requestBody);
    return response.data;
  }

  /**
   * Soft deletes a project
   * @param id - Project unique identifier
   * @returns Promise with void
   */
  async deleteProject(id: string): Promise<void> {
    await axiosInstance.delete(`/delete_project/${id}`);
  }

  /**
   * Fetches all active categories
   * Handles API response: { categories: [...], total, page, page_size }
   * @returns Promise with array of active categories
   */
  async getActiveCategories(): Promise<Category[]> {
    try {
      const response = await axiosInstance.get('/categories?status=active');

      console.log('Categories API Response:', response.data);

      let categories: Category[] = [];

      // Case 1: Direct response structure (most common)
      // response.data = { categories: [...], total, page, page_size }
      if (response?.data?.categories && Array.isArray(response.data.categories)) {
        categories = response.data.categories;
        console.log('Categories extracted (Case 1):', categories);
      }
      // Case 2: Wrapped in ApiResponse structure
      // response.data = { data: { categories: [...], total, page, page_size }, message, success, statusCode }
      else if (response?.data?.data?.categories && Array.isArray(response.data.data.categories)) {
        categories = response.data.data.categories;
      }
      // Case 3: response.data.data is directly the categories array
      // response.data = { data: [...] }
      else if (Array.isArray(response.data?.data)) {
        categories = response.data.data;
      }
      // Case 4: response.data is directly the categories array
      else if (Array.isArray(response.data)) {
        categories = response.data;
      }
      // Case 5: Try to find categories in nested object structure
      else if (response?.data?.data && typeof response.data.data === 'object') {
        // Try to find any array property that might be categories
        const dataObj = response.data.data;
        const arrayKeys = Object.keys(dataObj).filter(key => Array.isArray(dataObj[key]));
        if (arrayKeys.length > 0 && arrayKeys[0]) {
          categories = dataObj[arrayKeys[0]];
        }
      }
      
      // Filter and return only active categories
      const activeCategories = categories.filter((category) => category.status === 'active');

      console.log('Active categories being returned:', activeCategories);
      return activeCategories;
    } catch (error: any) {
      console.error('Error fetching categories:', error);
      throw error;
    }
  }

  /**
   * Fetches all users with optional search by email and role filter
   * Handles API response: { users: [...], total, page, page_size } or { items: [...], total, page, page_size }
   * @param searchQuery - Optional search query to filter users by email
   * @param role - Optional role to filter users (e.g., 'RFP_MANAGER', 'PANEL_MEMBER')
   * @param page - Page number (default: 1)
   * @param pageSize - Page size (default: 20)
   * @returns Promise with array of users
   */
  async getAllUsers(searchQuery?: string, role?: string, page: number = 1, pageSize: number = 20): Promise<User[]> {
    try {
      const params: Record<string, any> = {
        page,
        page_size: pageSize,
        sort_by: 'created_at',
        sort_order: 'desc',
        include_deleted: false,
      };

      // Add search query if provided
      if (searchQuery && searchQuery.trim()) {
        params.search = searchQuery.trim();
      }

      // Add role filter if provided
      if (role && role.trim()) {
        params.role = role.trim();
      }

      const response = await axiosInstance.get('/users', { params });
      
      let users: User[] = [];
      
      // Case 1: Direct response structure with users property
      // response.data = { users: [...], total, page, page_size }
      if (response?.data?.users && Array.isArray(response.data.users)) {
        users = response.data.users;
      }
      // Case 2: Direct response structure with items property
      // response.data = { items: [...], total, page, page_size }
      else if (response?.data?.items && Array.isArray(response.data.items)) {
        users = response.data.items;
      }
      // Case 3: Wrapped in ApiResponse structure with users property
      // response.data = { data: { users: [...], total, page, page_size }, message, success, statusCode }
      else if (response?.data?.data?.users && Array.isArray(response.data.data.users)) {
        users = response.data.data.users;
      }
      // Case 4: Wrapped in ApiResponse structure with items property
      // response.data = { data: { items: [...], total, page, page_size }, message, success, statusCode }
      else if (response?.data?.data?.items && Array.isArray(response.data.data.items)) {
        users = response.data.data.items;
      }
      // Case 5: response.data.data is directly the users array
      // response.data = { data: [...] }
      else if (Array.isArray(response.data?.data)) {
        users = response.data.data;
      }
      // Case 6: response.data is directly the users array
      else if (Array.isArray(response.data)) {
        users = response.data;
      }
      // Case 7: Try to find users/items in nested object structure
      else if (response?.data?.data && typeof response.data.data === 'object') {
        // Try to find any array property that might be users
        const dataObj = response.data.data;
        const arrayKeys = Object.keys(dataObj).filter(key => Array.isArray(dataObj[key]));
        if (arrayKeys.length > 0 && arrayKeys[0]) {
          users = dataObj[arrayKeys[0]];
        }
      }
      
      return users;
    } catch (error: any) {
      throw error;
    }
  }
}

/**
 * Exported project service instance
 */
export const projectService = new ProjectService();

