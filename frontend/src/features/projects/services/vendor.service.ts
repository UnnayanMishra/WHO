/**
 * Vendor service layer
 * Handles all API calls related to vendors
 */
import { axiosInstance } from '@core/config/axios.config';
import { AxiosResponse } from 'axios';

/**
 * Vendor interface from API response
 */
export interface VendorApiResponse {
  id: string;
  vendor_name: string;
  contact_email: string;
  contact_phone: string;
  proposal_count: number;
  added_by_name: string;
  created_at: string;
}

/**
 * List vendors response interface
 */
export interface ListVendorsResponse {
  vendors: VendorApiResponse[];
  total_count: number;
}

/**
 * Vendor proposal interface from API response
 */
export interface VendorProposal {
  id: string;
  vendor_name: string;
  original_filename: string;
  file_size_mb?: number;
  content_type?: string;
  tags: string[] | { name: string }[] | any[];
  virus_scan_status?: string;
  sharepoint_url?: string;
  uploaded_by_name?: string;
  is_downloadable?: boolean;
  created_at?: string;
  updated_at?: string;
}

/**
 * List vendor proposals response interface
 */
export interface ListVendorProposalsResponse {
  proposals: VendorProposal[];
  total_count?: number;
}

/**
 * Create vendor request interface
 */
export interface CreateVendorRequest {
  vendor_name: string;
  contact_email: string;
  contact_phone: string;
}

/**
 * Vendor service class
 * Provides methods for vendor operations
 */
class VendorService {
  /**
   * Lists all vendors for a project
   * @param projectId - Project ID
   * @returns Promise with list of vendors
   */
  async listVendors(projectId: string): Promise<VendorApiResponse[]> {
    try {
      const response: AxiosResponse<any> = 
        await axiosInstance.get(`/list_vendors/${projectId}`);

      let vendors: VendorApiResponse[] = [];

      // Case 1: Wrapped in ApiResponse structure
      // response.data = { data: { vendors: [...], total_count: number }, message, success, statusCode }
      if (response?.data?.data?.vendors && Array.isArray(response.data.data.vendors)) {
        vendors = response.data.data.vendors;
      }
      // Case 2: Direct response structure
      // response.data = { vendors: [...], total_count: number }
      else if (response?.data?.vendors && Array.isArray(response.data.vendors)) {
        vendors = response.data.vendors;
      }
      // Case 3: response.data.data is directly the vendors array
      else if (Array.isArray(response.data?.data)) {
        vendors = response.data.data;
      }
      // Case 4: response.data is directly the vendors array
      else if (Array.isArray(response.data)) {
        vendors = response.data;
      }

      return vendors;
    } catch (error: any) {
      // Return empty array on error to prevent UI breakage
      return [];
    }
  }

  /**
   * Creates a new vendor for a project
   * @param projectId - Project ID
   * @param data - Vendor data
   * @returns Promise with created vendor
   */
  async createVendor(projectId: string, data: CreateVendorRequest): Promise<VendorApiResponse> {
    try {
      const response: AxiosResponse<any> = 
        await axiosInstance.post(`/add_vendor/${projectId}`, data);

      let vendor: VendorApiResponse | null = null;

      // Case 1: Wrapped in ApiResponse structure
      if (response?.data?.data && typeof response.data.data === 'object' && 'id' in response.data.data) {
        vendor = response.data.data;
      }
      // Case 2: Direct vendor object
      else if (response?.data && typeof response.data === 'object' && 'id' in response.data) {
        vendor = response.data;
      }

      if (!vendor) {
        throw new Error('Invalid vendor response structure');
      }

      return vendor;
    } catch (error: any) {
      throw error;
    }
  }

  /**
   * Lists vendor proposals for a vendor
   * @param vendorId - Vendor ID to fetch proposals for
   * @returns Promise with list of vendor proposals
   */
  async listVendorProposals(vendorId: string): Promise<VendorProposal[]> {
    try {
      const url = `/list_vendor_proposals/${vendorId}`;
      
      const response: AxiosResponse<any> = await axiosInstance.get(url);

      let proposals: VendorProposal[] = [];

      // Case 1: Wrapped in ApiResponse structure with proposals property
      if (response?.data?.data?.proposals && Array.isArray(response.data.data.proposals)) {
        proposals = response.data.data.proposals;
      }
      // Case 2: Direct response structure with proposals property (most common case)
      else if (response?.data?.proposals && Array.isArray(response.data.proposals)) {
        proposals = response.data.proposals;
      }
      // Case 3: response.data.data is directly the proposals array
      else if (Array.isArray(response.data?.data)) {
        proposals = response.data.data;
      }
      // Case 4: response.data is directly the proposals array
      else if (Array.isArray(response.data)) {
        proposals = response.data;
      }

      return proposals;
    } catch (error: any) {
      // Return empty array on error to prevent UI breakage
      return [];
    }
  }

  /**
   * Deletes a vendor proposal
   * @param projectId - Project ID
   * @param proposalId - Proposal ID to delete
   * @returns Promise that resolves when deletion is successful
   */
  async deleteProposal(projectId: string, proposalId: string): Promise<void> {
    try {
      const url = `/delete_proposal/${projectId}/${proposalId}`;
      
      await axiosInstance.delete(url);
    } catch (error: any) {
      throw error;
    }
  }

  /**
   * Downloads a vendor proposal for viewing
   * API Endpoint: GET /api/v1/download_proposal/{projectId}/{proposalId}
   * @param projectId - Project ID
   * @param proposalId - Proposal ID to download
   * @returns Promise with object containing blob URL and content type
   */
  /**
   * Downloads a proposal document using the new API endpoint
   * API Endpoint: GET /api/v1/download_document/{proposal_id}/{doc_id}
   * @param proposalId - Proposal ID (used as both proposal_id and doc_id)
   * @param docId - Optional document ID (if different from proposalId)
   * @returns Promise with Blob data and content type
   */
  async downloadDocument(proposalId: string, docId?: string): Promise<Blob> {
    try {
      // Use docId if provided, otherwise use proposalId for both parameters
      const documentId = docId || proposalId;
      const url = `/download_document/${proposalId}/${documentId}`;
      
      const response = await axiosInstance.get(url, {
        responseType: 'blob', // Request binary data as Blob
        headers: {
          'Accept': 'application/octet-stream, */*',
          'ngrok-skip-browser-warning': 'true',
        },
      });

      // Return the blob directly
      return response.data;
    } catch (error: any) {
      throw error;
    }
  }

  /**
   * Downloads a proposal document (legacy method - kept for backward compatibility)
   * @deprecated Use downloadDocument instead
   * @param projectId - Project ID
   * @param proposalId - Proposal ID
   * @returns Promise with blob URL and content type
   */
  async downloadProposal(projectId: string, proposalId: string): Promise<{ blobUrl: string; contentType: string }> {
    try {
      const url = `/download_proposal/${projectId}/${proposalId}`;
      
      const response = await axiosInstance.get(url, {
        responseType: 'blob', // Important: request as blob to handle file download
      });

      // Get content type from response headers, fallback to application/octet-stream
      const contentType = response.headers['content-type'] || 
                          response.headers['Content-Type'] || 
                          'application/octet-stream';

      // Create a blob URL from the response with proper content type
      const blob = new Blob([response.data], { type: contentType });
      const blobUrl = URL.createObjectURL(blob);
      
      return { blobUrl, contentType };
    } catch (error: any) {
      throw error;
    }
  }

  /**
   * Runs eligibility test for all vendors in a project (bulk)
   * @param projectId - Project ID
   * @param forceRetest - Whether to force retest (default: false)
   * @returns Promise with eligibility test result
   */
  async runEligibilityTest(
    projectId: string,
    forceRetest: boolean = false
  ): Promise<any> {
    try {
      const url = `/run_eligibility_test_bulk/${projectId}`;
      
      // No timeout - wait until we get response
      // Use a very large number to effectively disable timeout
      const response: AxiosResponse<any> = await axiosInstance.post(url, {
        force_retest: forceRetest,
      }, {
        timeout: Number.MAX_SAFE_INTEGER, // Effectively no timeout - wait until response is received
      });

      // Return the response data
      return response?.data?.data || response?.data || response;
    } catch (error: any) {
      throw error;
    }
  }

  /**
   * Gets eligibility results for all vendors in a project (bulk)
   * API Endpoint: GET /api/v1/eligibility_results/{projectId}
   * @param projectId - Project ID
   * @returns Promise with eligibility results for all vendors
   */
  async getEligibilityResults(projectId: string): Promise<any> {
    try {
      const url = `/eligibility_results/${projectId}`;
      
      // No timeout - wait until we get response
      // Use a very large number to effectively disable timeout
      const response: AxiosResponse<any> = await axiosInstance.get(url, {
        timeout: Number.MAX_SAFE_INTEGER, // Effectively no timeout - wait until response is received
      });

      // Return the response data
      return response?.data?.data || response?.data || response;
    } catch (error: any) {
      throw error;
    }
  }
}

/**
 * Exported vendor service instance
 */
export const vendorService = new VendorService();

