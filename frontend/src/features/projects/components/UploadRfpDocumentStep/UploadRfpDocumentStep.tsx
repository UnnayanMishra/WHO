/**
 * UploadRfpDocumentStep Component - Redesigned
 * Matches the rfp-wizard ExtractCriteria page design with tabs
 */
import React, { useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  IconButton,
  CircularProgress,
  LinearProgress,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import {
  CloudUpload as UploadIcon,
  Description as FileTextIcon,
  Close as XIcon,
  Visibility as VisibilityIcon,
  Lock as LockIcon,
  TrackChanges as TargetIcon,
  EmojiEvents as AwardIcon,
  Refresh as RefreshIcon,
  TrendingUp as TrendingUpIcon,
} from '@mui/icons-material';
import { Button, Chip, Tabs, Card } from '@components/wrappers';
import { ProjectFormValues } from '../../types/project.types';
import { useNotification } from '@hooks/useNotification';
import { documentService } from '../../services/document.service';
import { useUploadRfpDocument } from '../../hooks/useUploadRfpDocument';
import { useAuthStore } from '@store/auth.store';
import { useDropzone } from 'react-dropzone';
import { MAX_FILE_SIZE } from '@utils/validators';
import { getProjectExtraction } from '../../services/rfp-extraction.service';

interface UploadRfpDocumentStepProps {
  values: ProjectFormValues;
  onChange: (values: Partial<ProjectFormValues>) => void;
  projectId?: string;
  projectData?: any; // Full project data
}

export const UploadRfpDocumentStep: React.FC<UploadRfpDocumentStepProps> = ({
  values,
  onChange,
  projectId,
  projectData,
}) => {
  const { showError, showSuccess } = useNotification();
  const { user } = useAuthStore();

  const isPanelMember =
    user?.roles?.some(
      (role: string) =>
        role === 'PANEL_MEMBER' || role === 'panel_member' || role.toLowerCase() === 'panel member'
    ) || false;

  const [viewingDocumentId, setViewingDocumentId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string | number>(0);
  const [forceReExtract, setForceReExtract] = useState(false);
  const [isReExtracting, setIsReExtracting] = useState(false);

  // Check if we need to load financial criteria from project data on mount
  React.useEffect(() => {
    if (projectData?.extracted_data?.financial_criteria && evaluationCriteria.length > 0) {
      const hasFinancial = evaluationCriteria.some((c: any) =>
        c.category?.toLowerCase().includes('financial')
      );

      if (!hasFinancial) {
        const financialCriteria = {
          criterion_id: 'Financial',
          criterion_name: 'Financial Evaluation',
          category: 'Financial',
          description: 'Financial evaluation based on cost and value',
          max_points: projectData.extracted_data.financial_criteria.weight_percentage || 30,
          weight: projectData.extracted_data.financial_criteria.weight_percentage || 30,
        };
        onChange({
          evaluationCriteria: [...evaluationCriteria, financialCriteria],
        });
      }
    }
  }, [projectData]);

  const {
    uploading,
    uploadingFiles,
    isAnalyzing,
    extractionCompleted,
    downloadingDocumentId,
    documents,
    eligibilityCriteria,
    evaluationCriteria,
    scoreCriteria,
    handleFileSelect,
    handleDeleteClick,
  } = useUploadRfpDocument(values, onChange, projectId);

  // Dropzone
  const onDrop = React.useCallback(
    async (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        await handleFileSelect(acceptedFiles);
      }
    },
    [handleFileSelect]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/msword': ['.doc'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/vnd.ms-excel': ['.xls'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'text/plain': ['.txt'],
      'application/vnd.ms-powerpoint': ['.ppt'],
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
    },
    multiple: true,
    disabled: uploading || isAnalyzing,
  });

  const handleViewDocument = async (doc: any) => {
    if (!projectId) {
      showError('Project ID is missing.');
      return;
    }

    setViewingDocumentId(doc.id);
    try {
      const blob = await documentService.downloadDocument(projectId, doc.id);
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (error: any) {
      showError(error?.response?.data?.message || 'Failed to open document.');
    } finally {
      setViewingDocumentId(null);
    }
  };

  const deleteDocument = async (documentId: string) => {
    try {
      await handleDeleteClick(documents.findIndex((d) => d.id === documentId), documents[0]);
      showSuccess('Document deleted successfully');
    } catch (error) {
      showError('Failed to delete document');
    }
  };

  const handleReExtract = async () => {
    if (!projectId) {
      showError('Project ID is missing.');
      return;
    }

    setIsReExtracting(true);
    try {
      const response = await getProjectExtraction(projectId, forceReExtract);

      // The API returns data nested in extracted_data
      const extractedData = response.extracted_data || response;

      // Ensure we're passing arrays
      const newEligibilityCriteria = Array.isArray(extractedData.eligibility_criteria)
        ? extractedData.eligibility_criteria
        : [];

      // Handle evaluation criteria - combine technical and financial
      let newEvaluationCriteria = Array.isArray(extractedData.evaluation_criteria)
        ? extractedData.evaluation_criteria
        : [];

      // Add financial criteria if it exists
      if (extractedData.financial_criteria) {
        const financialCriteria = {
          criterion_id: 'Financial',
          criterion_name: 'Financial Evaluation',
          category: 'Financial',
          description: 'Financial evaluation based on cost and value',
          max_points: extractedData.financial_criteria.weight_percentage || 30,
          weight: extractedData.financial_criteria.weight_percentage || 30,
        };
        newEvaluationCriteria = [...newEvaluationCriteria, financialCriteria];
      }

      const newScoringCriteria = Array.isArray(extractedData.scoring_criteria || extractedData.scoring_guidelines)
        ? (extractedData.scoring_criteria || extractedData.scoring_guidelines)
        : [];

      // Update the criteria with fresh extraction data using onChange
      onChange({
        eligibilityCriteria: newEligibilityCriteria,
        evaluationCriteria: newEvaluationCriteria,
        scoreCriteria: newScoringCriteria,
      });

      showSuccess('Extraction results refreshed successfully');
      // Reset force re-extract checkbox after successful extraction
      setForceReExtract(false);
    } catch (error: any) {
      showError(error?.response?.data?.message || 'Failed to refresh extraction results.');
    } finally {
      setIsReExtracting(false);
    }
  };

  // Ensure evaluationCriteria is always an array
  const safeEvaluationCriteria = Array.isArray(evaluationCriteria) ? evaluationCriteria : [];
  const safeEligibilityCriteria = Array.isArray(eligibilityCriteria) ? eligibilityCriteria : [];

  // Group evaluation criteria by main type (Technical vs Financial)
  const groupedEvaluationCriteria = React.useMemo(() => {
    return safeEvaluationCriteria.reduce((acc: any, criterion: any) => {
      // Determine if this is Financial or Technical
      const mainCategory = criterion.criterion_id === 'Financial' ||
                          criterion.category?.toLowerCase() === 'financial'
        ? 'Financial'
        : 'Technical';

      if (!acc[mainCategory]) {
        acc[mainCategory] = [];
      }
      acc[mainCategory].push(criterion);
      return acc;
    }, {});
  }, [safeEvaluationCriteria]);

  // Calculate totals dynamically
  const totalTechnicalMarks = safeEvaluationCriteria
    .filter((c: any) => c.criterion_id !== 'Financial' && !c.category?.toLowerCase().includes('financial'))
    .reduce((sum: number, c: any) => sum + (c.max_points || c.weight || 0), 0);

  const totalFinancialMarks = safeEvaluationCriteria
    .filter((c: any) => c.criterion_id === 'Financial' || c.category?.toLowerCase().includes('financial'))
    .reduce((sum: number, c: any) => sum + (c.max_points || c.weight || 0), 0);

  const totalMarks = totalTechnicalMarks + totalFinancialMarks;

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '250px 1fr', gap: 3 }}>
      {/* Left Sidebar - Documents */}
      <Box>
        <Paper sx={{ p: 2, border: '1px solid #e5e7eb' }}>
          <Typography sx={{ fontSize: '1.125rem', fontWeight: 600, mb: 1 }}>
            RFP Documents
          </Typography>
          <Typography sx={{ fontSize: '0.875rem', color: '#ef4444', mb: 2 }}>
            {documents.length} document(s)
          </Typography>

          {/* Document List */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 3 }}>
            {documents.map((doc) => (
              <Paper
                key={doc.id}
                sx={{
                  p: 1.5,
                  bgcolor: '#f9fafb',
                  border: '1px solid #e5e7eb',
                  cursor: 'pointer',
                  '&:hover': { bgcolor: '#f3f4f6' },
                }}
                onClick={() => handleViewDocument(doc)}
              >
                <Box sx={{ display: 'flex', alignItems: 'start', gap: 1 }}>
                  <FileTextIcon sx={{ fontSize: '1rem', color: '#3b82f6', mt: 0.25, flexShrink: 0 }} />
                  <Box sx={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                    <Typography
                      sx={{
                        fontSize: '0.75rem',
                        fontWeight: 500,
                        color: '#111827',
                        wordBreak: 'break-word',
                        lineHeight: 1.3,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                      title={doc.name}
                    >
                      {doc.name}
                    </Typography>
                    <Typography sx={{ fontSize: '0.7rem', color: '#6b7280', mt: 0.5 }}>
                      {doc.size ? `${(doc.size / 1024 / 1024).toFixed(2)} MB` : 'N/A'}
                    </Typography>
                  </Box>
                </Box>
              </Paper>
            ))}
          </Box>

          {/* Force Re-extract Checkbox */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
            <input
              type="checkbox"
              checked={forceReExtract}
              onChange={(e) => setForceReExtract(e.target.checked)}
              style={{ width: 16, height: 16 }}
            />
            <Typography sx={{ fontSize: '0.875rem', color: '#374151' }}>
              Force re-extract
            </Typography>
          </Box>

          {/* Re-extract Button */}
          <Button
            variant="contained"
            fullWidth
            startIcon={isReExtracting ? <CircularProgress size={16} sx={{ color: 'white' }} /> : <RefreshIcon />}
            disabled={uploading || isAnalyzing || isReExtracting}
            onClick={handleReExtract}
            sx={{
              textTransform: 'none',
              bgcolor: '#3b82f6',
              '&:hover': { bgcolor: '#2563eb' },
              fontSize: '0.875rem',
            }}
          >
            {isReExtracting ? 'Re-extracting...' : 'Re-extract Framework'}
          </Button>
        </Paper>
      </Box>

      {/* Right Content - Tabs */}
      <Box>
        {uploading && uploadingFiles.length > 0 && (
          <Paper sx={{ p: 2, mb: 2, bgcolor: '#dbeafe', border: '1px solid #3b82f6' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
              <CircularProgress size={20} />
              <Typography sx={{ fontSize: '0.875rem', fontWeight: 600 }}>
                Uploading document...
              </Typography>
            </Box>
            <LinearProgress sx={{ height: 6, borderRadius: 3 }} />
          </Paper>
        )}

        {isAnalyzing && !uploading && (
          <Paper sx={{ p: 2, mb: 2, bgcolor: '#dbeafe', border: '1px solid #3b82f6' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <CircularProgress size={20} />
              <Typography sx={{ fontSize: '0.875rem', fontWeight: 600 }}>
                Analyzing document and extracting criteria...
              </Typography>
            </Box>
          </Paper>
        )}

        {!uploading && !isAnalyzing && documents.length === 0 && (
          <Paper
            {...getRootProps()}
            sx={{
              p: 6,
              textAlign: 'center',
              border: '2px dashed',
              borderColor: isDragActive ? '#3b82f6' : '#d1d5db',
              bgcolor: isDragActive ? '#eff6ff' : 'transparent',
              cursor: 'pointer',
              '&:hover': { borderColor: '#3b82f6', bgcolor: '#eff6ff' },
            }}
          >
            <input {...getInputProps()} />
            <UploadIcon sx={{ fontSize: '3rem', color: '#9ca3af', mb: 2 }} />
            <Typography sx={{ fontSize: '1rem', fontWeight: 500, color: '#374151', mb: 0.5 }}>
              {isDragActive ? 'Drop files here...' : 'Drag and drop files here'}
            </Typography>
            <Typography sx={{ fontSize: '0.875rem', color: '#6b7280' }}>
              or click to select files
            </Typography>
            <Typography sx={{ fontSize: '0.75rem', color: '#9ca3af', mt: 1 }}>
              Supported: PDF, DOC, DOCX, XLS, XLSX, TXT, PPT, PPTX (Max 10MB)
            </Typography>
          </Paper>
        )}

        {extractionCompleted && documents.length > 0 && !uploading && !isAnalyzing && (
          <>
            <Tabs
              tabs={[
                { label: 'Overview', value: 0 },
                { label: `Eligibility (${safeEligibilityCriteria.length})`, value: 1 },
                { label: `Evaluation (${safeEvaluationCriteria.length})`, value: 2 },
                { label: 'Scoring', value: 3 },
              ]}
              value={activeTab}
              onChange={(_e, val) => setActiveTab(val)}
              sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}
            />

            {/* Overview Tab */}
            {activeTab === 0 && (
              <Box>
                {/* RFP Information */}
                <Paper sx={{ p: 3, mb: 3, border: '1px solid #e5e7eb' }}>
                  <Typography sx={{ fontSize: '1.25rem', fontWeight: 700, mb: 3 }}>
                    RFP Information
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3 }}>
                    <Box>
                      <Typography sx={{ fontSize: '0.75rem', color: '#6b7280', mb: 0.5 }}>
                        Title
                      </Typography>
                      <Typography sx={{ fontSize: '0.875rem', fontWeight: 500 }}>
                        {projectData?.name || projectData?.projectName || values.projectName || 'Untitled Project'}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography sx={{ fontSize: '0.75rem', color: '#6b7280', mb: 0.5 }}>
                        Project Manager
                      </Typography>
                      <Typography sx={{ fontSize: '0.875rem', fontWeight: 500 }}>
                        {(() => {
                          // Find RFP Manager from members
                          const manager = projectData?.members?.find(
                            (m: any) => m.project_role === 'rfp_manager' || m.project_role === 'PROJECT_MANAGER'
                          );
                          if (manager) {
                            return manager.name || manager.email || 'N/A';
                          }
                          // Fallback to project owner
                          return projectData?.created_by_name || projectData?.owner?.name || 'N/A';
                        })()}
                      </Typography>
                    </Box>
                  </Box>
                </Paper>

                {/* Extraction Summary */}
                <Typography sx={{ fontSize: '1.25rem', fontWeight: 700, mb: 2 }}>
                  Extraction Summary
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
                  <Paper
                    sx={{ p: 3, textAlign: 'center', bgcolor: '#fef2f2', border: '1px solid #fecaca' }}
                  >
                    <LockIcon sx={{ fontSize: '2rem', color: '#dc2626', mb: 1 }} />
                    <Typography sx={{ fontSize: '2rem', fontWeight: 700, color: '#dc2626' }}>
                      {safeEligibilityCriteria.length}
                    </Typography>
                    <Typography sx={{ fontSize: '0.875rem', fontWeight: 600, color: '#dc2626' }}>
                      Eligibility Criteria
                    </Typography>
                    <Typography sx={{ fontSize: '0.75rem', color: '#991b1b', mt: 0.5 }}>
                      Mandatory
                    </Typography>
                  </Paper>

                  <Paper
                    sx={{ p: 3, textAlign: 'center', bgcolor: '#eff6ff', border: '1px solid #bfdbfe' }}
                  >
                    <TargetIcon sx={{ fontSize: '2rem', color: '#3b82f6', mb: 1 }} />
                    <Typography sx={{ fontSize: '2rem', fontWeight: 700, color: '#3b82f6' }}>
                      {safeEvaluationCriteria.length}
                    </Typography>
                    <Typography sx={{ fontSize: '0.875rem', fontWeight: 600, color: '#3b82f6' }}>
                      Technical Criteria
                    </Typography>
                    <Typography sx={{ fontSize: '0.75rem', color: '#1e40af', mt: 0.5 }}>
                      {totalTechnicalMarks} marks
                    </Typography>
                  </Paper>

                  <Paper
                    sx={{ p: 3, textAlign: 'center', bgcolor: '#faf5ff', border: '1px solid #e9d5ff' }}
                  >
                    <AwardIcon sx={{ fontSize: '2rem', color: '#a855f7', mb: 1 }} />
                    <Typography sx={{ fontSize: '2rem', fontWeight: 700, color: '#a855f7' }}>
                      {totalMarks}
                    </Typography>
                    <Typography sx={{ fontSize: '0.875rem', fontWeight: 600, color: '#a855f7' }}>
                      Total Marks
                    </Typography>
                    <Typography sx={{ fontSize: '0.75rem', color: '#7e22ce', mt: 0.5 }}>
                      Tech + Financial
                    </Typography>
                  </Paper>
                </Box>
              </Box>
            )}

            {/* Eligibility Tab */}
            {activeTab === 1 && (
              <Box>
                {/* Header Section */}
                <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <LockIcon sx={{ fontSize: '1.5rem', color: '#dc2626' }} />
                    <Box>
                      <Typography sx={{ fontSize: '1.25rem', fontWeight: 700, color: '#111827' }}>
                        Eligibility Criteria
                      </Typography>
                      <Typography sx={{ fontSize: '0.875rem', color: '#6b7280', mt: 0.25 }}>
                        {safeEligibilityCriteria.length} mandatory requirements
                      </Typography>
                    </Box>
                  </Box>
                  <Chip
                    label="Mandatory"
                    sx={{
                      bgcolor: '#fef2f2',
                      color: '#dc2626',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      border: '1px solid #fecaca',
                    }}
                  />
                </Box>

                {/* Warning Box */}
                <Paper sx={{ p: 2.5, mb: 3, bgcolor: '#fef2f2', border: '1px solid #fecaca' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <LockIcon sx={{ fontSize: '1.25rem', color: '#dc2626' }} />
                    <Typography sx={{ fontSize: '0.875rem', color: '#991b1b' }}>
                      These criteria cannot be modified. All vendors must meet these requirements.
                    </Typography>
                  </Box>
                </Paper>

                {/* Criteria List */}
                <Box sx={{ maxHeight: 500, overflowY: 'auto', pr: 1 }}>
                  {safeEligibilityCriteria.map((criterion: any, index: number) => (
                    <Paper
                      key={index}
                      sx={{
                        p: 3,
                        mb: 2,
                        border: '1px solid #e5e7eb',
                        bgcolor: '#ffffff',
                        '&:hover': { boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)' },
                      }}
                    >
                      <Box sx={{ display: 'flex', gap: 2 }}>
                        {/* Badge */}
                        <Box
                          sx={{
                            width: 36,
                            height: 36,
                            borderRadius: '50%',
                            bgcolor: '#fee2e2',
                            color: '#dc2626',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.875rem',
                            fontWeight: 700,
                            flexShrink: 0,
                            border: '1px solid #fecaca',
                          }}
                        >
                          {criterion.criterion_id || `E${index + 1}`}
                        </Box>

                        {/* Content */}
                        <Box sx={{ flex: 1 }}>
                          <Typography sx={{ fontSize: '0.875rem', fontWeight: 700, mb: 1, color: '#111827' }}>
                            {criterion.category || 'Status'}
                          </Typography>
                          <Typography sx={{ fontSize: '0.875rem', color: '#374151', mb: 1.5, lineHeight: 1.6 }}>
                            {(() => {
                              // Get the main requirement text
                              let text = criterion.requirement ||
                                        criterion.criterion_text ||
                                        criterion.description ||
                                        criterion.text ||
                                        '';

                              // Parse out the evidence if it's in the same field
                              if (typeof text === 'string') {
                                // Remove "Evidence Required:" and everything after it
                                const evidenceMatch = text.match(/^(.*?)\s*Evidence Required:/i);
                                if (evidenceMatch) {
                                  return evidenceMatch[1].trim();
                                }
                                // Remove "Mandatory:" and everything after it
                                const mandatoryMatch = text.match(/^(.*?)\s*Mandatory:/i);
                                if (mandatoryMatch) {
                                  return mandatoryMatch[1].trim();
                                }
                              }

                              return text || 'No description available';
                            })()}
                          </Typography>
                          {(() => {
                            // Extract evidence from the text or from separate field
                            let evidenceText = criterion.evidence_required || criterion.evidence || '';

                            // If not in separate field, try to extract from the requirement text
                            if (!evidenceText) {
                              const text = criterion.requirement || criterion.criterion_text || '';
                              const evidenceMatch = text.match(/Evidence Required:\s*([^]*?)(?:\s*Mandatory:|$)/i);
                              if (evidenceMatch) {
                                evidenceText = evidenceMatch[1].trim();
                              }
                            }

                            return evidenceText ? (
                              <Paper sx={{ bgcolor: '#f9fafb', border: '1px solid #e5e7eb', p: 1.5 }}>
                                <Typography sx={{ fontSize: '0.75rem', color: '#6b7280', lineHeight: 1.5 }}>
                                  <Box component="span" sx={{ fontWeight: 600, color: '#374151' }}>Evidence:</Box> {evidenceText}
                                </Typography>
                              </Paper>
                            ) : null;
                          })()}
                        </Box>
                      </Box>
                    </Paper>
                  ))}
                </Box>
              </Box>
            )}

            {/* Evaluation Tab */}
            {activeTab === 2 && (
              <Box>
                {/* Header Section */}
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <TargetIcon sx={{ fontSize: '1.5rem', color: '#3b82f6' }} />
                    <Typography sx={{ fontSize: '1.25rem', fontWeight: 700, color: '#111827' }}>
                      Evaluation Criteria
                    </Typography>
                  </Box>
                  <Typography sx={{ fontSize: '0.875rem', color: '#6b7280' }}>
                    Scoring framework ({totalMarks} total marks)
                  </Typography>
                </Box>

                {/* Summary Cards - Dynamic */}
                <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(Object.keys(groupedEvaluationCriteria).length + 1, 4)}, 1fr)`, gap: 2, mb: 4 }}>
                  {Object.entries(groupedEvaluationCriteria).map(([category, criteria]: any) => {
                    const categoryTotal = criteria.reduce(
                      (sum: number, c: any) => sum + (c.max_points || 0),
                      0
                    );

                    // Determine colors for each category
                    const isFinancial = category.toLowerCase().includes('financial');
                    const isTechnical = category.toLowerCase().includes('technical') || category.toLowerCase().includes('tech');

                    let bgColor = '#dbeafe';
                    let borderColor = '#bfdbfe';
                    let textColor = '#3b82f6';
                    let textDarkColor = '#1e40af';

                    if (isFinancial) {
                      bgColor = '#d1fae5';
                      borderColor = '#a7f3d0';
                      textColor = '#10b981';
                      textDarkColor = '#065f46';
                    }

                    return (
                      <Paper key={category} sx={{ p: 3, textAlign: 'center', bgcolor: bgColor, border: `1px solid ${borderColor}` }}>
                        <Typography sx={{ fontSize: '2rem', fontWeight: 700, color: textColor }}>
                          {categoryTotal}
                        </Typography>
                        <Typography sx={{ fontSize: '0.875rem', color: textDarkColor, mt: 0.5 }}>
                          {category}
                        </Typography>
                      </Paper>
                    );
                  })}

                  {/* Total Card */}
                  <Paper sx={{ p: 3, textAlign: 'center', bgcolor: '#faf5ff', border: '1px solid #e9d5ff' }}>
                    <Typography sx={{ fontSize: '2rem', fontWeight: 700, color: '#a855f7' }}>
                      {totalMarks}
                    </Typography>
                    <Typography sx={{ fontSize: '0.875rem', color: '#7e22ce', mt: 0.5 }}>
                      Total
                    </Typography>
                  </Paper>
                </Box>

                {/* Criteria by Category */}
                <Box sx={{ maxHeight: 500, overflowY: 'auto', pr: 1 }}>
                  {Object.entries(groupedEvaluationCriteria).map(([category, criteria]: any) => {
                    const categoryTotal = criteria.reduce(
                      (sum: number, c: any) => sum + (c.max_points || 0),
                      0
                    );

                    // Determine category color scheme
                    const isTechnical = category.toLowerCase().includes('technical') ||
                                       category.toLowerCase().includes('tech') ||
                                       (!category.toLowerCase().includes('financial'));
                    const categoryColor = isTechnical ? '#3b82f6' : '#10b981';
                    const categoryBgLight = isTechnical ? '#eff6ff' : '#f0fdf4';
                    const categoryBgMedium = isTechnical ? '#dbeafe' : '#d1fae5';
                    const categoryTextDark = isTechnical ? '#1e40af' : '#065f46';

                    return (
                      <Box key={category} sx={{ mb: 4 }}>
                        {/* Category Header */}
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            mb: 2,
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                            <TrendingUpIcon sx={{ fontSize: '1.25rem', color: categoryColor }} />
                            <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: '#111827' }}>
                              {category}
                            </Typography>
                          </Box>
                          <Chip
                            label={`${categoryTotal} marks`}
                            sx={{
                              bgcolor: categoryBgMedium,
                              color: categoryTextDark,
                              fontSize: '0.75rem',
                              fontWeight: 600,
                            }}
                          />
                        </Box>

                        {/* Criteria List */}
                        {criteria.map((criterion: any, index: number) => (
                          <Paper
                            key={index}
                            sx={{
                              p: 3,
                              mb: 2,
                              border: '1px solid #e5e7eb',
                              bgcolor: '#ffffff',
                              '&:hover': { boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)' },
                            }}
                          >
                            <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                              {/* Badge */}
                              <Box
                                sx={{
                                  minWidth: 36,
                                  height: 36,
                                  borderRadius: '6px',
                                  bgcolor: categoryBgLight,
                                  color: categoryColor,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  flexShrink: 0,
                                  border: `1px solid ${categoryColor}20`,
                                }}
                              >
                                {criterion.criterion_id || `C${index + 1}`}
                              </Box>

                              {/* Content */}
                              <Box sx={{ flex: 1 }}>
                                {/* Show sub-category for Technical criteria */}
                                {category === 'Technical' && criterion.category && (
                                  <Chip
                                    label={criterion.category}
                                    size="small"
                                    variant="outlined"
                                    sx={{
                                      fontSize: '0.7rem',
                                      height: 20,
                                      mb: 1,
                                      borderColor: categoryColor,
                                      color: categoryColor,
                                    }}
                                  />
                                )}
                                <Typography sx={{ fontSize: '0.875rem', fontWeight: 700, mb: 1, color: '#111827' }}>
                                  {criterion.criterion_name || criterion.name}
                                </Typography>
                                <Typography sx={{ fontSize: '0.875rem', color: '#374151', lineHeight: 1.6 }}>
                                  {criterion.description || criterion.criterion_text}
                                </Typography>
                              </Box>

                              {/* Marks Badge */}
                              <Chip
                                label={`${criterion.max_points || 0} marks`}
                                sx={{
                                  bgcolor: '#d1fae5',
                                  color: '#065f46',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  flexShrink: 0,
                                }}
                              />
                            </Box>
                          </Paper>
                        ))}
                      </Box>
                    );
                  })}
                </Box>
              </Box>
            )}

            {/* Scoring Tab */}
            {activeTab === 3 && (
              <Box>
                {/* Scoring Guidelines Table */}
                <Paper sx={{ p: 3, border: '1px solid #e5e7eb', mb: 3 }}>
                  <Typography sx={{ fontSize: '1.25rem', fontWeight: 700, mb: 1 }}>
                    Scoring Guidelines
                  </Typography>
                  <Typography sx={{ fontSize: '0.875rem', color: '#6b7280', mb: 3 }}>
                    Rating scale and evaluation methodology
                  </Typography>

                  <TableContainer>
                    <Table>
                      <TableHead>
                        <TableRow sx={{ bgcolor: '#f9fafb' }}>
                          <TableCell sx={{ fontWeight: 600, fontSize: '0.875rem' }}>Score</TableCell>
                          <TableCell sx={{ fontWeight: 600, fontSize: '0.875rem' }}>Rating</TableCell>
                          <TableCell sx={{ fontWeight: 600, fontSize: '0.875rem' }}>
                            Definition
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {[
                          { score: '100%', rating: 'Excellent', definition: 'Excellent evidence of ability to exceed requirements' },
                          { score: '90%', rating: 'Good', definition: 'Good evidence of ability to exceed requirements' },
                          { score: '70%', rating: 'Satisfactory', definition: 'Satisfactory evidence of ability to support requirements' },
                          { score: '40%', rating: 'Poor', definition: 'Marginally acceptable or weak evidence of ability to support requirements' },
                          { score: '10%', rating: 'Very Poor', definition: 'Lack of evidence to demonstrate ability to comply with requirements' },
                          { score: '0%', rating: 'No submission', definition: 'Information has not been submitted or is unacceptable' },
                        ].map((row, index) => (
                          <TableRow key={index}>
                            <TableCell sx={{ fontSize: '0.875rem' }}>{row.score}</TableCell>
                            <TableCell>
                              <Chip
                                label={row.rating}
                                sx={{
                                  bgcolor: index === 0 ? '#d1fae5' : index === 5 ? '#fee2e2' : '#f3f4f6',
                                  color: index === 0 ? '#065f46' : index === 5 ? '#991b1b' : '#374151',
                                  fontSize: '0.75rem',
                                }}
                              />
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.875rem', color: '#6b7280' }}>
                              {row.definition}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Paper>

                {/* Criteria Breakdown by Category */}
                <Paper sx={{ p: 3, border: '1px solid #e5e7eb' }}>
                  <Typography sx={{ fontSize: '1.25rem', fontWeight: 700, mb: 1 }}>
                    Criteria Marks Breakdown
                  </Typography>
                  <Typography sx={{ fontSize: '0.875rem', color: '#6b7280', mb: 3 }}>
                    Maximum marks allocated to each criterion by category
                  </Typography>

                  <TableContainer>
                    <Table sx={{ border: '1px solid #e5e7eb' }}>
                      <TableHead>
                        <TableRow sx={{ bgcolor: '#f9fafb' }}>
                          <TableCell sx={{ fontWeight: 600, fontSize: '0.875rem', borderRight: '1px solid #e5e7eb' }}>Category</TableCell>
                          <TableCell sx={{ fontWeight: 600, fontSize: '0.875rem', borderRight: '1px solid #e5e7eb' }}>Criterion Name</TableCell>
                          <TableCell sx={{ fontWeight: 600, fontSize: '0.875rem', borderRight: '1px solid #e5e7eb' }}>Description</TableCell>
                          <TableCell sx={{ fontWeight: 600, fontSize: '0.875rem', textAlign: 'center', borderRight: '1px solid #e5e7eb' }}>Marks</TableCell>
                          <TableCell sx={{ fontWeight: 600, fontSize: '0.875rem', textAlign: 'center' }}>Mandatory</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {Object.entries(groupedEvaluationCriteria).map(([mainCategory, criteria]: any) => {
                          const categoryTotal = criteria.reduce(
                            (sum: number, c: any) => sum + (c.max_points || 0),
                            0
                          );
                          const isFinancial = mainCategory.toLowerCase().includes('financial');
                          const categoryColor = isFinancial ? '#10b981' : '#3b82f6';
                          const categoryBgLight = isFinancial ? '#eff6ff' : '#eff6ff';
                          const weightPercentage = isFinancial ? 30 : 70;

                          return criteria.map((criterion: any, idx: number) => (
                            <TableRow key={`${mainCategory}-${idx}`} sx={{ '&:hover': { bgcolor: '#f9fafb' } }}>
                              {/* Category column with rowspan */}
                              {idx === 0 && (
                                <TableCell
                                  rowSpan={criteria.length}
                                  sx={{
                                    fontSize: '0.875rem',
                                    fontWeight: 700,
                                    color: categoryColor,
                                    bgcolor: categoryBgLight,
                                    borderRight: '1px solid #e5e7eb',
                                    verticalAlign: 'top',
                                    p: 2,
                                  }}
                                >
                                  <Box>
                                    <Typography sx={{ fontSize: '0.875rem', fontWeight: 700, color: categoryColor, mb: 0.5 }}>
                                      {mainCategory}
                                    </Typography>
                                    <Typography sx={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                      {weightPercentage}% weight
                                    </Typography>
                                  </Box>
                                </TableCell>
                              )}

                              {/* Criterion Name */}
                              <TableCell sx={{ fontSize: '0.875rem', borderRight: '1px solid #e5e7eb', p: 2 }}>
                                {criterion.criterion_name || criterion.name || 'N/A'}
                              </TableCell>

                              {/* Description */}
                              <TableCell sx={{ fontSize: '0.875rem', color: '#6b7280', borderRight: '1px solid #e5e7eb', p: 2 }}>
                                {criterion.description || criterion.details || 'N/A'}
                              </TableCell>

                              {/* Marks */}
                              <TableCell sx={{ fontSize: '0.875rem', fontWeight: 700, textAlign: 'center', borderRight: '1px solid #e5e7eb', p: 2 }}>
                                <Chip
                                  label={criterion.max_points || 0}
                                  sx={{
                                    bgcolor: '#d1fae5',
                                    color: '#065f46',
                                    fontSize: '0.875rem',
                                    fontWeight: 700,
                                    minWidth: 40,
                                  }}
                                />
                              </TableCell>

                              {/* Mandatory */}
                              <TableCell sx={{ fontSize: '0.875rem', textAlign: 'center', p: 2 }}>
                                <Chip
                                  label="No"
                                  sx={{
                                    bgcolor: '#fee2e2',
                                    color: '#991b1b',
                                    fontSize: '0.75rem',
                                    height: 24,
                                  }}
                                />
                              </TableCell>
                            </TableRow>
                          ));
                        })}
                        {/* Total Row */}
                        <TableRow sx={{ bgcolor: '#eff6ff', borderTop: '2px solid #3b82f6' }}>
                          <TableCell colSpan={3} sx={{ fontSize: '0.875rem', fontWeight: 700, p: 2 }}>
                            Total Marks:
                          </TableCell>
                          <TableCell sx={{ fontSize: '1.125rem', fontWeight: 700, textAlign: 'center', color: '#3b82f6', p: 2 }}>
                            {totalMarks}
                          </TableCell>
                          <TableCell sx={{ p: 2 }}></TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Paper>
              </Box>
            )}
          </>
        )}
      </Box>
    </Box>
  );
};

export default UploadRfpDocumentStep;
