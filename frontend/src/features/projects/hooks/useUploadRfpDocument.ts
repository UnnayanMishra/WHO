/**
 * Custom hook for Upload RFP Document Step
 * Extracts all business logic from UploadRfpDocumentStep component
 * Handles state management, validations, event handlers, and React Query calls
 */
import { useState, useRef, useEffect } from 'react';
import { ProjectFormValues, UploadedDocument, Criteria } from '../types/project.types';
import { useNotification } from '@hooks/useNotification';
import { documentService } from '../services/document.service';
import { useListDocuments, useDeleteDocument, useGetExtraction, useDownloadDocumentMutation } from './useDocuments';

/**
 * Default eligibility criteria
 */
const defaultEligibilityCriteria: Criteria[] = [
  {
    name: 'Relevance',
    description: 'Relevance refers to how well the project aligns with goals or needs, efficiency measures how effectively resources are used, effectiveness assesses whether objectives are achieved',
  },
  {
    name: 'Quality of work',
    description: 'Quality of work reflects the accuracy and completeness of tasks, productivity measures how much work is done within deadlines, teamwork assesses collaboration with others',
  },
  {
    name: 'Functionality',
    description: 'Functionality examines how well the product performs its purpose, usability looks at how easy it is to use, design focuses on visual appeal and practicality',
  },
];

/**
 * Default evaluation criteria (same as eligibility for now)
 */
const defaultEvaluationCriteria: Criteria[] = [...defaultEligibilityCriteria];

/**
 * Return type for useUploadRfpDocument hook
 */
export interface UseUploadRfpDocumentReturn {
  // State
  eligibilityModalOpen: boolean;
  evaluationModalOpen: boolean;
  scoreModalOpen: boolean;
  uploading: boolean;
  uploadingFiles: File[];
  isAnalyzing: boolean;
  extractionCompleted: boolean;
  deleteConfirmationOpen: boolean;
  documentToDeleteIndex: number | null;
  isDeleting: boolean;
  isLoadingDocuments: boolean;
  downloadingDocumentId: string | null;
  viewingDocumentId: string | null;
  documents: UploadedDocument[];
  eligibilityCriteria: Criteria[];
  evaluationCriteria: Criteria[];
  scoreCriteria: Criteria[];

  // Handlers
  setEligibilityModalOpen: (open: boolean) => void;
  setEvaluationModalOpen: (open: boolean) => void;
  setScoreModalOpen: (open: boolean) => void;
  handleFileSelect: (files: File[]) => Promise<void>;
  handleDeleteClick: (index: number) => void;
  handleConfirmDelete: () => Promise<void>;
  handleCancelDelete: () => void;
  handleDownload: (documentId: string, fileName: string) => void;
}

/**
 * Custom hook for managing Upload RFP Document Step state and business logic
 * @param values - Form values
 * @param onChange - Handler for values change
 * @param projectId - Optional project ID (if project is already created)
 * @returns Upload RFP Document state and handlers
 */
export const useUploadRfpDocument = (
  values: ProjectFormValues,
  onChange: (values: Partial<ProjectFormValues>) => void,
  projectId?: string
): UseUploadRfpDocumentReturn => {
  const { showError, showSuccess } = useNotification();
  const [eligibilityModalOpen, setEligibilityModalOpen] = useState(false);
  const [evaluationModalOpen, setEvaluationModalOpen] = useState(false);
  const [scoreModalOpen, setScoreModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<File[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [extractionCompleted, setExtractionCompleted] = useState(false);
  const [shouldLoadDocuments, setShouldLoadDocuments] = useState(false);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [documentToDeleteIndex, setDocumentToDeleteIndex] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string | null>(null);
  const [viewingDocumentId, setViewingDocumentId] = useState<string | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch documents from API if projectId is available
  const { data: apiDocuments = [], isLoading: isLoadingDocuments, refetch: refetchDocuments } = useListDocuments(
    projectId,
    !!projectId && !uploading && !isAnalyzing && (shouldLoadDocuments || extractionCompleted)
  );

  // Fetch extraction data (eligibility and evaluation criteria) when documents are available
  const { 
    data: extractionData,
    refetch: refetchExtraction 
  } = useGetExtraction(
    projectId,
    !!projectId && apiDocuments.length > 0 && !uploading && !isAnalyzing
  );

  // Delete document mutation
  const deleteDocumentMutation = useDeleteDocument();

  // Download document mutation
  const downloadDocumentMutation = useDownloadDocumentMutation();

  /**
   * Converts File to UploadedDocument
   */
  const fileToDocument = (file: File, uniqueId: number): UploadedDocument => ({
    id: `doc-${uniqueId}`,
    name: file.name,
    size: file.size,
    type: file.type,
    file,
  });

  /**
   * Converts API Document to UploadedDocument
   * Maps the actual API response fields to the expected format
   */
  const apiDocumentToUploadedDocument = (doc: any): UploadedDocument => {
    const name = doc.original_filename || doc.name || '';
    const sizeInBytes = doc.file_size_mb ? Math.round(doc.file_size_mb * 1024 * 1024) : (doc.size || 0);
    const type = doc.content_type || doc.type || '';
    
    return {
      id: doc.id,
      name: name,
      size: sizeInBytes,
      type: type,
      file: new File([], name, { type: type }),
      uploaded_by_name: doc.uploaded_by_name,
      created_at: doc.created_at,
      url: doc.url,
    };
  };

  /**
   * Initial load: Enable document loading when component mounts with projectId
   */
  useEffect(() => {
    if (projectId && !shouldLoadDocuments && !uploading) {
      setShouldLoadDocuments(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, uploading]);

  /**
   * Sync API documents with form values when they're fetched from list_documents API
   */
  useEffect(() => {
    if (projectId && !uploading && shouldLoadDocuments) {
      const uploadedDocs = apiDocuments.map(apiDocumentToUploadedDocument);
      onChange({ rfpDocuments: uploadedDocs });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiDocuments, projectId, uploading, shouldLoadDocuments]);

  /**
   * Converts eligibility criteria array from API to Criteria[] format
   */
  const parseEligibilityCriteria = (eligibilityCriteria: any[] | null | undefined): Criteria[] => {
    if (!eligibilityCriteria || !Array.isArray(eligibilityCriteria) || eligibilityCriteria.length === 0) {
      return [];
    }

    // Return the raw eligibility criteria with all fields preserved
    return eligibilityCriteria.map((criterion) => ({
      ...criterion,
      // Also add backward compatible fields for components that might use old format
      name: criterion.category || 'General',
      description: criterion.requirement || criterion.description || '',
      details: criterion.requirement || '',
    }));
  };

  /**
   * Converts evaluation criteria (technical + financial) from API to Criteria[] format
   */
  const parseEvaluationCriteria = (evaluationCriteria: any | null | undefined): Criteria[] => {
    if (!evaluationCriteria) {
      return [];
    }

    const allCriteria: Criteria[] = [];

    // Add technical criteria with all original fields preserved
    if (evaluationCriteria.technical_criteria && Array.isArray(evaluationCriteria.technical_criteria)) {
      const technicalCriteria = evaluationCriteria.technical_criteria.map((criterion: any) => ({
        ...criterion,
        // Add backward compatible fields
        name: criterion.criterion_name || criterion.category || 'Technical',
        description: criterion.description || '',
        details: criterion.description || '',
        max_points: criterion.max_points !== undefined && criterion.max_points !== null ? criterion.max_points : undefined,
      }));
      allCriteria.push(...technicalCriteria);
    }

    // Add financial criteria
    if (evaluationCriteria.financial_criteria) {
      const financialCriterion = {
        criterion_id: 'Financial',
        category: 'Financial',
        criterion_name: 'Financial Evaluation',
        description: 'Financial evaluation based on cost and value for money',
        max_points: evaluationCriteria.financial_criteria.weight_percentage || evaluationCriteria.financial_weight || 30,
        weight_percentage: evaluationCriteria.financial_criteria.weight_percentage || evaluationCriteria.financial_weight || 30,
        evaluation_method: evaluationCriteria.financial_criteria.evaluation_method,
        // Add backward compatible fields
        name: 'Financial Evaluation',
        details: evaluationCriteria.financial_criteria.evaluation_method || 'Financial evaluation based on cost and value for money',
      };
      allCriteria.push(financialCriterion);
    }

    return allCriteria;
  };

  /**
   * Converts scoring guidelines from API to Criteria[] format
   */
  const parseScoringGuidelines = (scoringGuidelines: any | null | undefined): Criteria[] => {
    if (!scoringGuidelines) {
      return [];
    }

    const criteria: Criteria[] = [];

    if (scoringGuidelines.scoring_scale && Array.isArray(scoringGuidelines.scoring_scale)) {
      scoringGuidelines.scoring_scale.forEach((item: any) => {
        criteria.push({
          name: `${item.score_range || 'N/A'}: ${item.rating_label || 'Rating'}`,
          description: item.definition || '',
          details: item.score_range || '',
        });
      });
    }

    if (scoringGuidelines.formulas) {
      const formulaParts: string[] = [];
      if (scoringGuidelines.formulas.combined_score_formula) {
        formulaParts.push(`Combined Score: ${scoringGuidelines.formulas.combined_score_formula}`);
      }
      if (scoringGuidelines.formulas.technical_rating_formula) {
        formulaParts.push(`Technical Rating: ${scoringGuidelines.formulas.technical_rating_formula}`);
      }
      if (scoringGuidelines.formulas.financial_rating_formula) {
        formulaParts.push(`Financial Rating: ${scoringGuidelines.formulas.financial_rating_formula}`);
      }
      
      if (formulaParts.length > 0) {
        criteria.push({
          name: 'Scoring Formulas',
          description: formulaParts.join('\n'),
        });
      }
    }

    if (scoringGuidelines.additional_rules && Array.isArray(scoringGuidelines.additional_rules) && scoringGuidelines.additional_rules.length > 0) {
      criteria.push({
        name: 'Additional Rules',
        description: scoringGuidelines.additional_rules.join('\n'),
      });
    }

    return criteria;
  };

  /**
   * Polls the extraction API until extraction is completed or an error occurs
   */
  const pollExtractionUntilComplete = async (
    projectId: string,
    intervalMs: number = 2500
  ): Promise<void> => {
    if (!projectId) {
      return;
    }

    setIsAnalyzing(true);
    setExtractionCompleted(false);

    const poll = async (): Promise<void> => {
      try {
        const extractionResult = await documentService.getExtraction(projectId);

        if (extractionResult.extraction_status === 'completed') {
          setIsAnalyzing(false);
          setExtractionCompleted(true);
          if (pollingIntervalRef.current) {
            clearTimeout(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }
          
          await refetchExtraction();
          await refetchDocuments();
          return;
        }

        if (extractionResult.extraction_error !== null && extractionResult.extraction_error !== '') {
          setIsAnalyzing(false);
          setExtractionCompleted(false);
          if (pollingIntervalRef.current) {
            clearTimeout(pollingIntervalRef.current);
            pollingIntervalRef.current = null;
          }
          showError('Unable to extract data. Please try again.');
          return;
        }

        pollingIntervalRef.current = setTimeout(poll, intervalMs);
      } catch (error: any) {
        setIsAnalyzing(false);
        setExtractionCompleted(false);
        if (pollingIntervalRef.current) {
          clearTimeout(pollingIntervalRef.current);
          pollingIntervalRef.current = null;
        }
        showError('Unable to extract data. Please try again.');
      }
    };

    pollingIntervalRef.current = setTimeout(poll, intervalMs);
  };

  /**
   * Cleanup polling interval on unmount
   */
  useEffect(() => {
    return () => {
      if (pollingIntervalRef.current) {
        clearTimeout(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, []);

  /**
   * Check if extraction is already completed on initial load
   */
  useEffect(() => {
    if (extractionData && extractionData.extraction_status === 'completed' && !isAnalyzing && !uploading) {
      setExtractionCompleted(true);
    }
  }, [extractionData, isAnalyzing, uploading]);

  /**
   * Sync extraction data (eligibility, evaluation, and score criteria) when fetched from get_extraction API
   */
  useEffect(() => {
    if (
      extractionData &&
      projectId &&
      !uploading &&
      !isAnalyzing &&
      extractionCompleted &&
      extractionData.extraction_status === 'completed' &&
      extractionData.extracted_data
    ) {
      const extractedData = extractionData.extracted_data;
      
      const eligibilityCriteria = parseEligibilityCriteria(extractedData.eligibility_criteria);
      const evaluationCriteria = parseEvaluationCriteria(extractedData.evaluation_criteria);
      const scoreCriteria = parseScoringGuidelines(extractedData.scoring_guidelines);
      
      if (eligibilityCriteria.length > 0 || evaluationCriteria.length > 0 || scoreCriteria.length > 0) {
        const updates: Partial<ProjectFormValues> = {};
        
        if (eligibilityCriteria.length > 0) {
          updates.eligibilityCriteria = eligibilityCriteria;
        }
        
        if (evaluationCriteria.length > 0) {
          updates.evaluationCriteria = evaluationCriteria;
        }
        
        if (scoreCriteria.length > 0) {
          updates.scoreCriteria = scoreCriteria;
        }
        
        onChange(updates);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extractionData, projectId, uploading, isAnalyzing, extractionCompleted]);

  /**
   * Handles file selection and upload
   */
  const handleFileSelect = async (files: File[]): Promise<void> => {
    if (files.length === 0) return;
    
    const existingNames = new Set((values.rfpDocuments || []).map(doc => doc.name));
    const newFiles = files.filter(file => !existingNames.has(file.name));
    
    if (newFiles.length === 0) {
      return;
    }

    if (projectId) {
      setUploading(true);
      setUploadingFiles(newFiles);
      setIsAnalyzing(false);
      setExtractionCompleted(false);
      
      try {
        await documentService.uploadDocuments(projectId, newFiles);
        
        showSuccess(`Successfully uploaded ${newFiles.length} file(s)`);
        
        setUploading(false);
        setUploadingFiles([]);
        setIsAnalyzing(true);
        setExtractionCompleted(false);
        
        await refetchDocuments();
        await pollExtractionUntilComplete(projectId);
        
      } catch (error: any) {
        showError(`Failed to upload documents: ${error.response?.data?.message || error.message || 'Unknown error'}`);
        setUploading(false);
        setUploadingFiles([]);
        setIsAnalyzing(false);
        setExtractionCompleted(false);
      }
    } else {
      const newDocuments = newFiles.map((file, index) => 
        fileToDocument(file, Date.now() + index)
      );
      const updatedDocuments = [...(values.rfpDocuments || []), ...newDocuments];
      onChange({ rfpDocuments: updatedDocuments });
    }
  };

  /**
   * Opens delete confirmation dialog
   */
  const handleDeleteClick = (index: number): void => {
    setDocumentToDeleteIndex(index);
    setDeleteConfirmationOpen(true);
  };

  /**
   * Handles document deletion after confirmation
   */
  const handleConfirmDelete = async (): Promise<void> => {
    if (documentToDeleteIndex === null) {
      return;
    }

    const index = documentToDeleteIndex;
    const currentDocuments = projectId 
      ? apiDocuments.map(apiDocumentToUploadedDocument) 
      : (values.rfpDocuments || []);
    
    if (index < 0 || index >= currentDocuments.length) {
      showError('Invalid document index');
      setDeleteConfirmationOpen(false);
      setDocumentToDeleteIndex(null);
      return;
    }

    const documentToDelete = currentDocuments[index];
    
    if (!documentToDelete || !documentToDelete.id) {
      showError('Document not found or missing ID');
      setDeleteConfirmationOpen(false);
      setDocumentToDeleteIndex(null);
      return;
    }

    setIsDeleting(true);

    if (projectId) {
      const documentIdToDelete = documentToDelete.id;

      try {
        await deleteDocumentMutation.mutateAsync({
          projectId,
          documentId: documentIdToDelete,
        });
        
        await refetchDocuments();
        
        setDeleteConfirmationOpen(false);
        setDocumentToDeleteIndex(null);
      } catch (error: any) {
        // Error handling is done by the mutation hook
      } finally {
        setIsDeleting(false);
      }
    } else {
      const updatedDocuments = [...currentDocuments];
      updatedDocuments.splice(index, 1);
      onChange({ rfpDocuments: updatedDocuments });
      showSuccess('Document removed successfully');
      setDeleteConfirmationOpen(false);
      setDocumentToDeleteIndex(null);
      setIsDeleting(false);
    }
  };

  /**
   * Handles canceling delete confirmation
   */
  const handleCancelDelete = (): void => {
    setDeleteConfirmationOpen(false);
    setDocumentToDeleteIndex(null);
  };

  /**
   * Handles document download
   */
  const handleDownload = (documentId: string, fileName: string): void => {
    if (!projectId) {
      showError('Project ID is missing. Cannot download document.');
      return;
    }
    
    // Set downloading state
    setDownloadingDocumentId(documentId);
    
    downloadDocumentMutation.mutate(
      {
        projectId,
        documentId,
        fileName,
      },
      {
        onSuccess: () => {
          // Clear downloading state on success
          setDownloadingDocumentId(null);
        },
        onError: () => {
          // Clear downloading state on error
          setDownloadingDocumentId(null);
        },
      }
    );
  };

  // Use data from list_documents API only when projectId exists
  const documents = projectId 
    ? apiDocuments.map(apiDocumentToUploadedDocument) 
    : (values.rfpDocuments || []);
  const eligibilityCriteria = values.eligibilityCriteria || defaultEligibilityCriteria;
  const evaluationCriteria = values.evaluationCriteria || defaultEvaluationCriteria;
  const scoreCriteria = values.scoreCriteria || [];

  return {
    // State
    eligibilityModalOpen,
    evaluationModalOpen,
    scoreModalOpen,
    uploading,
    uploadingFiles,
    isAnalyzing,
    extractionCompleted,
    deleteConfirmationOpen,
    documentToDeleteIndex,
    isDeleting,
    isLoadingDocuments,
    downloadingDocumentId,
    viewingDocumentId,
    documents,
    eligibilityCriteria,
    evaluationCriteria,
    scoreCriteria,

    // Handlers
    setEligibilityModalOpen,
    setEvaluationModalOpen,
    setScoreModalOpen,
    handleFileSelect,
    handleDeleteClick,
    handleConfirmDelete,
    handleCancelDelete,
    handleDownload,
  };
};

