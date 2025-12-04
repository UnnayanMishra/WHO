/**
 * Category service layer
 * Handles all API calls related to categories
 */
import { BaseService } from '@services/base.service';
import { AxiosResponse } from 'axios';
import { axiosInstance } from '@core/config/axios.config';
import { ApiResponse } from '@core/types';

/**
 * Category interface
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
 * Categories response interface
 */
export interface CategoriesResponse {
  categories: Category[];
  total: number;
  page: number;
  page_size: number;
}

/**
 * Category service class
 * Provides methods for category operations
 */
class CategoryService extends BaseService<Category> {
  /**
   * Creates a new category service instance
   */
  constructor() {
    super('/categories');
  }

  /**
   * Fetches all active categories
   * @returns Promise with categories response
   */
  async getAllCategories(): Promise<CategoriesResponse> {
    const response: AxiosResponse<ApiResponse<CategoriesResponse>> = await axiosInstance.get(
      this.endpoint
    );
    return response.data.data;
  }

  /**
   * Gets only active categories
   * @returns Promise with array of active categories
   */
  async getActiveCategories(): Promise<Category[]> {
    const response = await this.getAllCategories();
    return response.categories.filter((category) => category.status === 'active');
  }
}

/**
 * Exported category service instance
 */
export const categoryService = new CategoryService();

