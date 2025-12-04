/**
 * UploadRfpDocumentStep Component - Redesigned
 * Step 2: Upload RFP Document with improved UI based on rfp-wizard flow
 * UI follows the UploadRFP and ExtractCriteria patterns from rfp-wizard
 */
import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button as MuiButton,
  CircularProgress,
  LinearProgress,
  IconButton,
  Divider,
  Paper,
  Skeleton,
} from '@mui/material';
import {
  CloudUpload as UploadIcon,
  Description as FileTextIcon,
  Close as XIcon,
  Visibility as VisibilityIcon,
  Download as DownloadIcon,
  AutoAwesome as SparklesIcon,
  Lock as LockIcon,
  TrackChanges as TargetIcon,
  EmojiEvents as AwardIcon,
  TrendingUp as TrendingUpIcon,
} from '@mui/icons-material';
import { Card, Tabs, Chip, Button, FileUpload } from '@components/wrappers';
import { ProjectFormValues } from '../../types/project.types';
import { useNotification } from '@hooks/useNotification';
import { documentService } from '../../services/document.service';
import { useUploadRfpDocument } from '../../hooks/useUploadRfpDocument';
import { useAuthStore } from '@store/auth.store';
import { MAX_FILE_SIZE } from '@utils/validators';

/**
 * Props for UploadRfpDocumentStep component
 */
interface UploadRfpDocumentStepProps {
  /**
   * Form values
   */
  values: ProjectFormValues;
  /**
   * Handler for values change
   */
  onChange: (values: Partial<ProjectFormValues>) => void;
  /**
   * Optional project ID (if project is already created)
   */
  projectId?: string;
}

/**
 * UploadRfpDocumentStep Component
 * @param props - Component props
 * @returns JSX Element
 */
export const UploadRfpDocumentStep: React.FC<UploadRfpDocumentStepProps> = ({
  values,
  onChange,
  projectId,
}) => {
  const { showError, showSuccess } = useNotification();
  const { user } = useAuthStore();

  // Check if user is a Panel Member
  const isPanelMember =
    user?.roles?.some(
      (role: string) =>
        role === 'PANEL_MEMBER' || role === 'panel_member' || role.toLowerCase() === 'panel member'
    ) || false;

  // Local state
  const [viewingDocumentId, setViewingDocumentId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string | number>(0);

  // Use custom hook for all business logic
  const {
    uploading,
    uploadingFiles,
    isAnalyzing,
    extractionCompleted,
    isLoadingDocuments,
    downloadingDocumentId,
    documents,
    eligibilityCriteria,
    evaluationCriteria,
    scoreCriteria,
    handleFileSelect,
    handleDeleteClick,
  } = useUploadRfpDocument(values, onChange, projectId);

  // File upload handler
  const handleFileUpload = React.useCallback(
    async (files: File[]) => {
      if (files.length > 0) {
        await handleFileSelect(files);
      }
    },
    [handleFileSelect]
  );

  // Delete document handler
  const deleteDocument = async (documentId: string) => {
    try {
      await handleDeleteClick(documents.findIndex((d) => d.id === documentId), documents[0]);
      showSuccess('Document deleted successfully');
    } catch (error) {
      showError('Failed to delete document');
    }
  };

  // View document handler
  const handleViewDocument = async (doc: any) => {
    if (!projectId) {
      showError('Project ID is missing. Cannot open document.');
      return;
    }

    if (!doc.id) {
      showError('Document ID is missing. Cannot open document.');
      return;
    }

    setViewingDocumentId(doc.id);

    try {
      const blob = await documentService.downloadDocument(projectId, doc.id);
      const blobUrl = URL.createObjectURL(blob);
      const contentType = blob.type || 'application/octet-stream';

      const viewableTypes = ['application/pdf', 'image/', 'text/', 'application/json'];
      const canViewInBrowser = viewableTypes.some((type) => contentType.includes(type));

      if (canViewInBrowser) {
        window.open(blobUrl, '_blank');
      } else {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = doc.name || 'document';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }

      setTimeout(() => {
        URL.revokeObjectURL(blobUrl);
      }, 1000);
    } catch (error: any) {
      const errorMessage =
        error?.response?.data?.message || error?.message || 'Failed to open document.';
      showError(errorMessage);
    } finally {
      setViewingDocumentId(null);
    }
  };

  // Group technical criteria by category
  const groupedTechnicalCriteria = React.useMemo(() => {
    return evaluationCriteria.reduce((acc: any, criterion: any) => {
      const category = criterion.category || 'Other';
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push(criterion);
      return acc;
    }, {});
  }, [evaluationCriteria]);

  return (
    <Box sx={{ minHeight: '60vh', bgcolor: 'grey.50', p: 4, borderRadius: 2 }}>
      {/* Upload Area Card */}
      <Card
        title="Upload RFP Documents"
        subtitle="Upload the Request for Proposal documents that will be analyzed for eligibility criteria"
        sx={{ mb: 4 }}
      >
        {/* Drag and Drop Zone */}
        <FileUpload
          onFileSelect={handleFileUpload}
          accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.ppt,.pptx"
          maxSize={MAX_FILE_SIZE}
          multiple
          disabled={uploading || isAnalyzing || isLoadingDocuments}
          helperText="Supported formats: PDF, DOC, DOCX, XLS, XLSX, TXT, PPT, PPTX (Max 10MB per file)"
          onValidationError={(error) => showError(error)}
        />

        {/* Upload Progress */}
        {uploading && uploadingFiles.length > 0 && (
          <Box sx={{ mt: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
              <CircularProgress size={20} />
              <Typography variant="body2" fontWeight={600}>
                Uploading document...
              </Typography>
            </Box>
            <LinearProgress sx={{ height: 8, borderRadius: 4 }} />
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              Files: {uploadingFiles.map((f) => f.name).join(', ')}
            </Typography>
          </Box>
        )}

        {/* Analyzing Progress */}
        {isAnalyzing && !uploading && (
          <Box
            sx={{
              mt: 3,
              p: 2,
              bgcolor: 'info.lighter',
              borderRadius: 1,
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <CircularProgress size={20} />
            <Typography variant="body2" fontWeight={600}>
              Analyzing document and extracting criteria...
            </Typography>
          </Box>
        )}

        {/* Uploaded Documents List */}
        {documents.length > 0 && !uploading && !isAnalyzing && (
          <Box sx={{ mt: 4 }}>
            <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 2 }}>
              Uploaded Documents ({documents.length})
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {documents.map((doc) => (
                <Paper
                  key={doc.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    p: 2,
                    bgcolor: 'grey.50',
                    border: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1, minWidth: 0 }}>
                    <FileTextIcon style={{ width: 20, height: 20, color: '#3b82f6' }} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={500} noWrap>
                        {doc.name || 'Untitled'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {doc.size ? `${(doc.size / 1024 / 1024).toFixed(2)} MB` : 'N/A'} •{' '}
                        {doc.created_at ? new Date(doc.created_at).toLocaleDateString() : 'N/A'}
                      </Typography>
                    </Box>
                    <Chip label="Verified" color="success" size="small" />
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <IconButton size="small" onClick={() => handleViewDocument(doc)}>
                      <VisibilityIcon style={{ width: 16, height: 16 }} />
                    </IconButton>
                    {!isPanelMember && (
                      <IconButton size="small" onClick={() => deleteDocument(doc.id)}>
                        <XIcon style={{ width: 16, height: 16 }} />
                      </IconButton>
                    )}
                  </Box>
                </Paper>
              ))}
            </Box>
          </Box>
        )}
      </Card>

      {/* Extracted Criteria Section with Tabs */}
      {extractionCompleted && documents.length > 0 && !uploading && !isAnalyzing && (
        <Card title="Extracted Criteria" subtitle="AI-powered analysis of your RFP documents">
          <Tabs
            tabs={[
              { label: 'Overview', value: 0 },
              { label: `Eligibility (${eligibilityCriteria.length})`, value: 1 },
              { label: `Evaluation (${evaluationCriteria.length})`, value: 2 },
              { label: 'Scoring', value: 3 },
            ]}
            value={activeTab}
            onChange={(_e, val) => setActiveTab(val)}
            sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}
          />

          {/* Overview Tab */}
          {activeTab === 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
                <Paper
                  sx={{
                    p: 3,
                    textAlign: 'center',
                    bgcolor: 'error.lighter',
                    border: '1px solid',
                    borderColor: 'error.light',
                  }}
                >
                  <LockIcon
                    style={{ width: 24, height: 24, color: '#dc2626', margin: '0 auto 8px' }}
                  />
                  <Typography variant="h4" fontWeight="bold" color="error.main">
                    {eligibilityCriteria.length}
                  </Typography>
                  <Typography variant="body2" color="error.main" fontWeight={500} sx={{ mt: 0.5 }}>
                    Eligibility Criteria
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Mandatory
                  </Typography>
                </Paper>
                <Paper
                  sx={{
                    p: 3,
                    textAlign: 'center',
                    bgcolor: 'primary.lighter',
                    border: '1px solid',
                    borderColor: 'primary.light',
                  }}
                >
                  <TargetIcon
                    style={{ width: 24, height: 24, color: '#2563eb', margin: '0 auto 8px' }}
                  />
                  <Typography variant="h4" fontWeight="bold" color="primary.main">
                    {evaluationCriteria.length}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="primary.main"
                    fontWeight={500}
                    sx={{ mt: 0.5 }}
                  >
                    Evaluation Criteria
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Technical
                  </Typography>
                </Paper>
                <Paper
                  sx={{
                    p: 3,
                    textAlign: 'center',
                    bgcolor: 'secondary.lighter',
                    border: '1px solid',
                    borderColor: 'secondary.light',
                  }}
                >
                  <AwardIcon
                    style={{ width: 24, height: 24, color: '#9333ea', margin: '0 auto 8px' }}
                  />
                  <Typography variant="h4" fontWeight="bold" color="secondary.main">
                    {scoreCriteria.length}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="secondary.main"
                    fontWeight={500}
                    sx={{ mt: 0.5 }}
                  >
                    Score Criteria
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Total
                  </Typography>
                </Paper>
              </Box>
            </Box>
          )}

          {/* Eligibility Tab */}
          {activeTab === 1 && (
            <Box sx={{ maxHeight: 500, overflowY: 'auto' }}>
              <Paper
                sx={{
                  p: 2,
                  mb: 2,
                  bgcolor: 'error.lighter',
                  border: '1px solid',
                  borderColor: 'error.light',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <LockIcon style={{ width: 16, height: 16, color: '#dc2626' }} />
                  <Typography variant="body2" color="error.dark">
                    These criteria cannot be modified. All vendors must meet these requirements.
                  </Typography>
                </Box>
              </Paper>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {eligibilityCriteria.map((criterion: any, index: number) => (
                  <Paper
                    key={index}
                    sx={{
                      p: 2,
                      border: '1px solid',
                      borderColor: 'error.light',
                      bgcolor: 'background.paper',
                    }}
                  >
                    <Box sx={{ display: 'flex', gap: 2 }}>
                      <Chip
                        label={`E${index + 1}`}
                        size="small"
                        sx={{
                          bgcolor: 'error.lighter',
                          color: 'error.main',
                          borderColor: 'error.light',
                        }}
                      />
                      <Box sx={{ flex: 1 }}>
                        <Chip label={criterion.category || 'General'} size="small" sx={{ mb: 1 }} />
                        <Typography variant="body2" sx={{ mb: 1 }}>
                          {criterion.criterion_text || criterion.requirement || criterion.name}
                        </Typography>
                        {criterion.evidence_required && (
                          <Typography variant="caption" color="text.secondary">
                            <strong>Evidence:</strong> {criterion.evidence_required}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  </Paper>
                ))}
              </Box>
            </Box>
          )}

          {/* Evaluation Tab */}
          {activeTab === 2 && (
            <Box sx={{ maxHeight: 500, overflowY: 'auto' }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {Object.entries(groupedTechnicalCriteria).map(([category, criteria]: any) => (
                  <Box key={category}>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        mb: 2,
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <TrendingUpIcon style={{ width: 20, height: 20, color: '#2563eb' }} />
                        <Typography variant="h6" fontWeight={600}>
                          {category}
                        </Typography>
                      </Box>
                      <Chip
                        label={`${criteria.reduce((sum: number, c: any) => sum + (c.max_points || 0), 0)} marks`}
                        color="primary"
                        size="small"
                      />
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {criteria.map((criterion: any, index: number) => (
                        <Paper
                          key={index}
                          sx={{
                            p: 2,
                            border: '1px solid',
                            borderColor: 'primary.light',
                          }}
                        >
                          <Box
                            sx={{
                              display: 'flex',
                              alignItems: 'start',
                              justifyContent: 'space-between',
                              gap: 2,
                            }}
                          >
                            <Box sx={{ flex: 1 }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                                <Chip label={criterion.criterion_id} size="small" />
                                <Typography variant="body2" fontWeight={600}>
                                  {criterion.criterion_name || criterion.name}
                                </Typography>
                              </Box>
                              <Typography variant="body2" color="text.secondary">
                                {criterion.description || criterion.criterion_text}
                              </Typography>
                            </Box>
                            <Chip
                              label={`${criterion.max_points || 0} marks`}
                              color="success"
                              size="small"
                            />
                          </Box>
                        </Paper>
                      ))}
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          )}

          {/* Scoring Tab */}
          {activeTab === 3 && (
            <Box>
              <Typography variant="body2" color="text.secondary">
                Scoring guidelines and methodology will be displayed here.
              </Typography>
            </Box>
          )}
        </Card>
      )}
    </Box>
  );
};

export default UploadRfpDocumentStep;
