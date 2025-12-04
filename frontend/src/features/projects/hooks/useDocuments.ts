/**
 * Custom hooks for document operations
 * Provides React Query hooks for document CRUD operations
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  documentService,
  Document,
  ExtractionResponse,
  DocumentUploadResponse,
} from '../services/document.service';
import { useNotification } from '@hooks/useNotification';

/**
 * Query keys for document queries
 * Centralized query key factory for document-related queries
 */
export const documentQueryKeys = {
  /**
   * Query key for document lists
   * @param projectId - Project ID
   */
  lists: (projectId: string) => ['documents', 'list', projectId] as const,
  /**
   * Query key for extraction data
   * @param projectId - Project ID
   */
  extraction: (projectId: string) => ['documents', 'extraction', projectId] as const,
};

/**
 * Hook to list documents for a project
 * @param projectId - Project ID
 * @param enabled - Whether the query should be enabled
 * @returns Query object with documents data
 */
export const useListDocuments = (projectId: string | null | undefined, enabled: boolean = true) => {
  return useQuery<Document[], Error>({
    queryKey: documentQueryKeys.lists(projectId || ''),
    queryFn: () => {
      if (!projectId) {
        throw new Error('Project ID is required');
      }
      return documentService.listDocuments(projectId);
    },
    enabled: enabled && !!projectId,
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 5 * 60 * 1000, // 5 minutes (formerly cacheTime)
  });
};

/**
 * Hook to get extraction data (eligibility and evaluation criteria) for a project
 * @param projectId - Project ID
 * @param enabled - Whether the query should be enabled
 * @returns Query object with extraction data
 */
export const useGetExtraction = (projectId: string | null | undefined, enabled: boolean = true) => {
  return useQuery<ExtractionResponse, Error>({
    queryKey: documentQueryKeys.extraction(projectId || ''),
    queryFn: () => {
      if (!projectId) {
        throw new Error('Project ID is required');
      }
      return documentService.getExtraction(projectId);
    },
    enabled: enabled && !!projectId,
    staleTime: 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000, // 5 minutes
  });
};

/**
 * Hook to delete a document
 * @returns Mutation object with delete function
 */
export const useDeleteDocument = () => {
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useNotification();

  return useMutation<void, Error, { projectId: string; documentId: string }>({
    mutationFn: async ({ projectId, documentId }) => {
      try {
        return await documentService.deleteDocument(projectId, documentId);
      } catch (error: any) {
        // Handle network errors
        if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
          throw new Error('Network error: Unable to connect to the server. Please check your connection.');
        }
        // Handle validation errors
        if (error.response?.status === 400) {
          const errorMessage = error.response.data?.message || 'Invalid request. Please check the document ID.';
          throw new Error(errorMessage);
        }
        // Handle API errors
        if (error.response) {
          throw new Error(error.response.data?.message || 'Failed to delete document');
        }
        throw new Error(error.message || 'An unexpected error occurred');
      }
    },
    onSuccess: (_, variables) => {
      // Invalidate and refetch documents list for the project
      queryClient.invalidateQueries({ queryKey: documentQueryKeys.lists(variables.projectId) });
      showSuccess('Document deleted successfully');
    },
    onError: (error: Error) => {
      showError(error.message || 'Failed to delete document');
    },
  });
};

/**
 * Hook to upload a single document for a project
 * @returns Mutation object with upload function
 */
export const useUploadDocument = () => {
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useNotification();

  return useMutation<DocumentUploadResponse, Error, { projectId: string; file: File }>({
    mutationFn: async ({ projectId, file }) => {
      try {
        return await documentService.uploadDocument(projectId, file);
      } catch (error: any) {
        // Handle network errors
        if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
          throw new Error(
            'Network error: Unable to connect to the server. Please check your connection.'
          );
        }
        // Handle validation errors
        if (error.response?.status === 400) {
          const errorMessage =
            error.response.data?.message || 'Invalid file. Please check the file format and size.';
          throw new Error(errorMessage);
        }
        // Handle API errors
        if (error.response) {
          throw new Error(error.response.data?.message || 'Failed to upload document');
        }
        throw new Error(error.message || 'An unexpected error occurred');
      }
    },
    onSuccess: (_, variables) => {
      // Invalidate and refetch documents list for the project
      queryClient.invalidateQueries({ queryKey: documentQueryKeys.lists(variables.projectId) });
      showSuccess('Document uploaded successfully');
    },
    onError: (error: Error) => {
      showError(error.message || 'Failed to upload document');
    },
  });
};

/**
 * Hook to upload multiple documents for a project
 * @returns Mutation object with upload function
 */
export const useUploadDocuments = () => {
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useNotification();

  return useMutation<DocumentUploadResponse[], Error, { projectId: string; files: File[] }>({
    mutationFn: async ({ projectId, files }) => {
      try {
        return await documentService.uploadDocuments(projectId, files);
      } catch (error: any) {
        // Handle network errors
        if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
          throw new Error(
            'Network error: Unable to connect to the server. Please check your connection.'
          );
        }
        // Handle validation errors
        if (error.response?.status === 400) {
          const errorMessage =
            error.response.data?.message || 'Invalid files. Please check the file formats and sizes.';
          throw new Error(errorMessage);
        }
        // Handle API errors
        if (error.response) {
          throw new Error(error.response.data?.message || 'Failed to upload documents');
        }
        throw new Error(error.message || 'An unexpected error occurred');
      }
    },
    onSuccess: (_, variables) => {
      // Invalidate and refetch documents list for the project
      queryClient.invalidateQueries({ queryKey: documentQueryKeys.lists(variables.projectId) });
      showSuccess('Documents uploaded successfully');
    },
    onError: (error: Error) => {
      showError(error.message || 'Failed to upload documents');
    },
  });
};

/**
 * Hook to download a document
 * Returns a mutation that downloads the document as a Blob and triggers browser download
 * @returns Mutation object with download function
 */
export const useDownloadDocumentMutation = () => {
  const { showError } = useNotification();

  return useMutation<Blob, Error, { projectId: string; documentId: string; fileName: string }>({
    mutationFn: async ({ projectId, documentId }) => {
      try {
        return await documentService.downloadDocument(projectId, documentId);
      } catch (error: any) {
        // Handle network errors
        if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
          throw new Error(
            'Network error: Unable to connect to the server. Please check your connection.'
          );
        }
        // Handle validation errors
        if (error.response?.status === 400) {
          const errorMessage =
            error.response.data?.message || 'Invalid document. Please check the document ID.';
          throw new Error(errorMessage);
        }
        // Handle API errors
        if (error.response) {
          throw new Error(error.response.data?.message || 'Failed to download document');
        }
        throw new Error(error.message || 'An unexpected error occurred');
      }
    },
    onSuccess: (blob, variables) => {
      // Create a download URL from the blob
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = variables.fileName;
      document.body.appendChild(link);
      link.click();
      
      // Clean up
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    },
    onError: (error: Error) => {
      showError(error.message || 'Failed to download document');
    },
  });
};

