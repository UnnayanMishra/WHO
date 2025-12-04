/**
 * Types for RFP Document Upload with Extraction
 */

export interface ExtractionResult {
  eligibility_criteria: string | null;
  evaluation_criteria: string | null;
  score_criteria: string | null;
  extraction_status: 'pending' | 'processing' | 'completed' | 'failed';
  extraction_error: string | null;
  extracted_at: string | null;
}

export interface DocumentUploadWithExtractionResponse {
  id: string;
  project_id: string;
  original_filename: string;
  file_size_bytes: number;
  file_size_mb: number;
  content_type: string;
  virus_scan_status: string;
  uploaded_at: string;
  message: string;
  extraction: ExtractionResult | null;
}

export interface ExtractionResponse {
  id: string;
  document_id: string;
  eligibility_criteria: string | null;
  evaluation_criteria: string | null;
  score_criteria: string | null;
  extraction_status: string;
  extraction_error: string | null;
  extracted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScoreGuidelineUploadResponse {
  id: string;
  project_id: string;
  original_filename: string;
  file_size_bytes: number;
  file_size_mb: number;
  content_type: string;
  uploaded_at: string;
  uploaded_by: string;
  message: string;
}

export interface ScoreGuidelineListItem {
  id: string;
  original_filename: string;
  file_size_bytes: number;
  file_size_mb: number;
  uploaded_by_name: string;
  created_at: string;
}

export interface ScoreGuidelineListResponse {
  project_id: string;
  guidelines: ScoreGuidelineListItem[];
  total_count: number;
}

export interface DocumentListItem {
  id: string;
  original_filename: string;
  file_size_mb: number;
  content_type: string;
  virus_scan_status: string;
  uploaded_by_name: string;
  is_downloadable: boolean;
  created_at: string;
}

export interface EvaluationCriterion {
  name: string;
  description: string;
  weight: number | null;
  max_score: number | null;
}
