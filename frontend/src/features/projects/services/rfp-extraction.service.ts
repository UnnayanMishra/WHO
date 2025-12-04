/**
 * RFP Extraction Service
 *
 * API service for RFP document upload with extraction
 */

import { axiosInstance } from '@core/config/axios.config';
import {
  DocumentUploadWithExtractionResponse,
  ExtractionResponse,
  ScoreGuidelineUploadResponse,
  ScoreGuidelineListResponse,
  DocumentListItem
} from '../types';

const API_BASE = '/api/v1';

/**
 * Upload RFP document with automatic extraction
 */
export const uploadRFPWithExtraction = async (
  projectId: string,
  file: File
): Promise<DocumentUploadWithExtractionResponse> => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await axiosInstance.post<DocumentUploadWithExtractionResponse>(
    `${API_BASE}/upload_rfp_with_extraction/${projectId}`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );

  return response.data;
};

/**
 * Get extraction results for a document
 */
export const getExtraction = async (
  projectId: string,
  documentId: string
): Promise<ExtractionResponse> => {
  const response = await axiosInstance.get<ExtractionResponse>(
    `${API_BASE}/get_extraction/${projectId}/${documentId}`
  );

  return response.data;
};

/**
 * Get extraction results for project
 */
export const getProjectExtraction = async (
  projectId: string,
  forceReextract: boolean = false
): Promise<ExtractionResponse> => {
  const response = await axiosInstance.get<ExtractionResponse>(
    `${API_BASE}/get_extraction/${projectId}`,
    {
      params: {
        force_reextract: forceReextract
      }
    }
  );

  return response.data;
};

/**
 * Upload score guideline (Excel only)
 */
export const uploadScoreGuideline = async (
  projectId: string,
  file: File
): Promise<ScoreGuidelineUploadResponse> => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await axiosInstance.post<ScoreGuidelineUploadResponse>(
    `${API_BASE}/upload_score_guideline/${projectId}`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );

  return response.data;
};

/**
 * List score guidelines for a project
 */
export const listScoreGuidelines = async (
  projectId: string
): Promise<ScoreGuidelineListResponse> => {
  const response = await axiosInstance.get<ScoreGuidelineListResponse>(
    `${API_BASE}/list_score_guidelines/${projectId}`
  );

  return response.data;
};

/**
 * Delete a score guideline
 */
export const deleteScoreGuideline = async (
  projectId: string,
  guidelineId: string
): Promise<void> => {
  await axiosInstance.delete(
    `${API_BASE}/delete_score_guideline/${projectId}/${guidelineId}`
  );
};

/**
 * List documents for a project
 */
export const listDocuments = async (
  projectId: string
): Promise<DocumentListItem[]> => {
  const response = await axiosInstance.get<DocumentListItem[]>(
    `${API_BASE}/list_documents/${projectId}`
  );

  return response.data;
};

/**
 * Delete a document
 */
export const deleteDocument = async (
  projectId: string,
  documentId: string
): Promise<void> => {
  await axiosInstance.delete(
    `${API_BASE}/delete_document/${projectId}/${documentId}`
  );
};

/**
 * Download a document
 */
export const downloadDocument = async (
  projectId: string,
  documentId: string
): Promise<Blob> => {
  const response = await axiosInstance.get(
    `${API_BASE}/download_document/${projectId}/${documentId}`,
    {
      responseType: 'blob',
    }
  );

  return response.data;
};

export default {
  uploadRFPWithExtraction,
  getExtraction,
  getProjectExtraction,
  uploadScoreGuideline,
  listScoreGuidelines,
  deleteScoreGuideline,
  listDocuments,
  deleteDocument,
  downloadDocument,
};
