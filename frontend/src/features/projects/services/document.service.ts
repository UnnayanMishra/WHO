/**
 * Document service layer
 * Handles all API calls related to document uploads
 */
import { axiosInstance } from '@core/config/axios.config';
import { AxiosResponse } from 'axios';
import { ApiResponse } from '@core/types';

/**
 * Document upload response interface
 */
export interface DocumentUploadResponse {
  id: string;
  name: string;
  url?: string;
  size?: number;
  type?: string;
}

/**
 * Document interface (for listing documents)
 * Matches the actual API response structure from list_documents
 */
export interface Document {
  id: string;
  original_filename: string;
  file_size_mb: number;
  content_type: string;
  virus_scan_status?: string;
  uploaded_by_name?: string;
  is_downloadable?: boolean;
  created_at?: string;
  updated_at?: string;
  // Legacy fields for backward compatibility
  name?: string;
  size?: number;
  type?: string;
  url?: string;
}

/**
 * Document service class
 * Provides methods for document upload operations
 */
class DocumentService {
  /**
   * Uploads a document for a project
   * @param projectId - Project ID
   * @param file - File to upload
   * @returns Promise with upload response
   */
  async uploadDocument(projectId: string, file: File): Promise<DocumentUploadResponse> {
    const formData = new FormData();
    formData.append('files', file);

    const response: AxiosResponse<ApiResponse<DocumentUploadResponse>> = await axiosInstance.post(
      `/upload_document/${projectId}`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 300000, // 5 minutes timeout for file uploads (large files may take longer)
      }
    );
    return response.data.data;
  }

  /**
   * Uploads multiple documents for a project in a single request
   * @param projectId - Project ID
   * @param files - Array of files to upload
   * @returns Promise with array of upload responses
   */
  async uploadDocuments(projectId: string, files: File[]): Promise<DocumentUploadResponse[]> {
    const formData = new FormData();
    
    // Append all files to the 'files' field (API accepts multiple files with same field name)
    files.forEach((file) => {
      formData.append('files', file);
    });

    const response: AxiosResponse<ApiResponse<DocumentUploadResponse | DocumentUploadResponse[]>> = await axiosInstance.post(
      `/upload_document/${projectId}`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    
    // If the API returns a single object for single file or array for multiple files
    const data = response.data.data;
    return Array.isArray(data) ? data : [data];
  }

  /**
   * Lists all documents for a project
   * @param projectId - Project ID
   * @returns Promise with array of documents
   */
  async listDocuments(projectId: string): Promise<Document[]> {
    const response: AxiosResponse<ApiResponse<Document[]> | Document[]> = await axiosInstance.get(
      `/list_documents/${projectId}`
    );
    
    // Handle different response structures
    if (Array.isArray(response.data)) {
      return response.data;
    } else if (response.data?.data && Array.isArray(response.data.data)) {
      return response.data.data;
    }
    
    return [];
  }

  /**
   * Deletes a document from a project
   * API Endpoint: DELETE /api/v1/delete_document/{projectId}/{documentId}
   * @param projectId - Project ID
   * @param documentId - Document ID to delete
   * @returns Promise with void
   * @throws Error if deletion fails
   */
  async deleteDocument(projectId: string, documentId: string): Promise<void> {
    await axiosInstance.delete(`/delete_document/${projectId}/${documentId}`);
  }

  /**
   * Gets document data/URL for viewing
   * API Endpoint: GET /api/v1/get_document/{projectId}/{documentId}
   * @param projectId - Project ID
   * @param documentId - Document ID
   * @returns Promise with document URL or data
   */
  async getDocument(projectId: string, documentId: string): Promise<string> {
    const response = await axiosInstance.get(`/get_document/${projectId}/${documentId}`, {
      responseType: 'json', // Ensure Axios parses JSON response
    });

    let documentUrl: string | null = null;

    // Case 1: Wrapped in ApiResponse structure with data.url or data.download_url
    if (response?.data?.data) {
      if (typeof response.data.data === 'string') {
        documentUrl = response.data.data; // Direct URL string
      } else if (response.data.data.url) {
        documentUrl = response.data.data.url;
      } else if (response.data.data.download_url) {
        documentUrl = response.data.data.download_url;
      }
    }
    // Case 2: Direct object in response.data with url or download_url
    else if (response?.data && typeof response.data === 'object') {
      if (response.data.url) {
        documentUrl = response.data.url;
      } else if (response.data.download_url) {
        documentUrl = response.data.download_url;
      }
    }
    // Case 3: Direct URL string in response.data
    else if (typeof response.data === 'string') {
      documentUrl = response.data;
    }

    if (!documentUrl) {
      // Fallback: Construct the download URL based on the API base URL
      const baseURL = axiosInstance.defaults.baseURL || '';
      documentUrl = `${baseURL}/download_document/${projectId}/${documentId}`;
    }
    return documentUrl;
  }

  /**
   * Downloads a document as a binary file
   * API Endpoint: GET /api/v1/download_document/{projectId}/{documentId}
   * @param projectId - Project ID (RFP ID)
   * @param documentId - Document ID
   * @returns Promise with Blob data
   */
  async downloadDocument(projectId: string, documentId: string): Promise<Blob> {
    const response = await axiosInstance.get(`/download_document/${projectId}/${documentId}`, {
      responseType: 'blob', // Request binary data as Blob
      headers: {
        accept: 'application/json',
      },
    });
    return response.data;
  }

  /**
   * Uploads proposal documents for a vendor
   * API Endpoint: POST /api/v1/upload_proposal/{projectId}/{vendorId}
   * @param projectId - Project ID
   * @param vendorId - Vendor ID
   * @param files - Array of files to upload
   * @param tagIds - Optional array of existing tag IDs (comma-separated string will be sent)
   * @param newTagNames - Optional array of new tag names to create (comma-separated string will be sent)
   * @param sharepointUrl - Optional SharePoint URL
   * @param onUploadProgress - Optional progress callback
   * @returns Promise with upload response
   */
  async uploadProposal(
    projectId: string,
    vendorId: string,
    files: File[],
    tagIds?: string[],
    newTagNames?: string[],
    sharepointUrl?: string,
    onUploadProgress?: (progress: number) => void
  ): Promise<DocumentUploadResponse[]> {
    const formData = new FormData();
    
    // Append all files
    files.forEach((file) => {
      formData.append('files', file);
    });
    
    // Append tag IDs as comma-separated string if provided
    if (tagIds && tagIds.length > 0) {
      formData.append('tag_ids', tagIds.join(','));
    }
    
    // Append new tag names as comma-separated string if provided
    if (newTagNames && newTagNames.length > 0) {
      formData.append('new_tag_names', newTagNames.join(','));
    }
    
    // Append sharepoint URL if provided
    if (sharepointUrl) {
      formData.append('sharepoint_url', sharepointUrl);
    } else {
      formData.append('sharepoint_url', '');
    }

    const config: any = {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 300000, // 5 minutes timeout for file uploads
    };

    // Add progress tracking if callback provided
    if (onUploadProgress) {
      config.onUploadProgress = (progressEvent: any) => {
        if (progressEvent.total) {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onUploadProgress(percentCompleted);
        }
      };
    }

    const response: AxiosResponse<ApiResponse<DocumentUploadResponse | DocumentUploadResponse[]>> = 
      await axiosInstance.post(
        `/upload_proposal/${projectId}/${vendorId}`,
        formData,
        config
      );
    
    // Handle response structure
    const data = response.data?.data || response.data;
    return Array.isArray(data) ? data : [data];
  }

  /**
   * Triggers RFP document data extraction for a project
   * API Endpoint: POST /api/v1/extract_rfp/{projectId}
   * @param projectId - Project ID
   * @returns Promise with extraction response
   */
  async extractRfpDocument(projectId: string): Promise<any> {
    try {
      const response = await axiosInstance.post(`/extract_criteria/${projectId}`);
      return response?.data?.data || response?.data || response;
    } catch (error: any) {
      throw error;
    }
  }

  /**
   * Gets extracted criteria (eligibility, evaluation, and score) for a project
   * API Endpoint: GET /api/v1/get_extraction/{projectId}
   * @param projectId - Project ID
   * @returns Promise with extraction data containing eligibility, evaluation, and score criteria
   */
  async getExtraction(projectId: string): Promise<ExtractionResponse> {
    const response = await axiosInstance.get(`/get_extraction/${projectId}`);
    
    // Handle different response structures
    let extractionData: ExtractionResponse | null = null;

    // Case 1: Wrapped in ApiResponse structure
    // response.data = { data: { id, project_id, extracted_data: {...}, ... }, ... }
    if (response?.data?.data && typeof response.data.data === 'object') {
      extractionData = response.data.data;
    }
    // Case 2: Direct object in response.data
    // response.data = { id, project_id, extracted_data: {...}, ... }
    else if (response?.data && typeof response.data === 'object' && response.data.id) {
      extractionData = response.data;
    }

    if (!extractionData) {
      throw new Error('Invalid extraction response structure');
    }

    return extractionData;
  }
}

/**
 * Eligibility criterion from API
 */
export interface EligibilityCriterion {
  criterion_id: string;
  category: string;
  requirement: string;
  evidence_required: string;
  is_mandatory: boolean;
}

/**
 * Technical criterion from API
 */
export interface TechnicalCriterion {
  criterion_id: string;
  category: string;
  criterion_name: string;
  description: string;
  max_points: number;
  weight_percentage: number | null;
  minimum_threshold: number | null;
}

/**
 * Financial criteria from API
 */
export interface FinancialCriteria {
  weight_percentage: number | null;
  evaluation_method: string | null;
}

/**
 * Evaluation criteria from API
 */
export interface EvaluationCriteria {
  technical_criteria: TechnicalCriterion[];
  financial_criteria: FinancialCriteria;
  overall_minimum_technical_score: number | null;
  technical_weight: number | null;
  financial_weight: number | null;
}

/**
 * Scoring scale item from API
 */
export interface ScoringScaleItem {
  score_range: string;
  rating_label: string;
  definition: string;
}

/**
 * Scoring formulas from API
 */
export interface ScoringFormulas {
  technical_rating_formula: string | null;
  financial_rating_formula: string | null;
  combined_score_formula: string | null;
}

/**
 * Scoring guidelines from API
 */
export interface ScoringGuidelines {
  scoring_scale: ScoringScaleItem[];
  formulas: ScoringFormulas;
  additional_rules: string[];
}

/**
 * Document info from API
 */
export interface DocumentInfo {
  rfp_title?: string;
  rfp_reference?: string;
  organization?: string;
  closing_date?: string;
}

/**
 * Extraction notes from API
 */
export interface ExtractionNotes {
  warnings: string[];
  confidence_level: string;
  sections_not_found: string[];
}

/**
 * Extracted data from API
 */
export interface ExtractedData {
  document_info?: DocumentInfo;
  eligibility_criteria: EligibilityCriterion[];
  evaluation_criteria: EvaluationCriteria;
  scoring_guidelines: ScoringGuidelines;
  extraction_notes?: ExtractionNotes;
}

/**
 * Extraction response interface
 * Contains eligibility, evaluation, and score criteria extracted from documents
 * Matches the new API response structure
 */
export interface ExtractionResponse {
  id: string;
  project_id: string;
  extracted_data: ExtractedData;
  extraction_status: string;
  extraction_error: string | null;
  extracted_at: string;
  created_at: string;
  updated_at: string;
}

/**
 * Exported document service instance
 */
export const documentService = new DocumentService();

