/**
 * UploadRfpDocumentStep Component
 * Step 2: Upload RFP Document
 * UI-only component - all business logic is in useUploadRfpDocument hook
 */
import React, { useState } from 'react';
import { Box, Typography, Button as MuiButton, CircularProgress, LinearProgress } from '@mui/material';
import { FileUpload, Dialog } from '@components/wrappers';
import { DocumentList } from '../DocumentList';
import { CriteriaModal } from '../CriteriaModal';
import { ProjectFormValues } from '../../types/project.types';
import { Visibility as VisibilityIcon } from '@mui/icons-material';
import { MAX_FILE_SIZE } from '@utils/validators';
import { useNotification } from '@hooks/useNotification';
import { documentService } from '../../services/document.service';
import { useUploadRfpDocument } from '../../hooks/useUploadRfpDocument';
import { useAuthStore } from '@store/auth.store';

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
  const { showError } = useNotification();
  const { user } = useAuthStore();
  
  // Check if user is a Panel Member (system role or project role)
  const isPanelMember = user?.roles?.some(
    (role: string) => 
      role === 'PANEL_MEMBER' || 
      role === 'panel_member' ||
      role.toLowerCase() === 'panel member'
  ) || false;

  // Local state for viewing document (since hook doesn't expose setter yet)
  const [viewingDocumentId, setViewingDocumentId] = useState<string | null>(null);

  // Use custom hook for all business logic
  const {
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
  } = useUploadRfpDocument(values, onChange, projectId);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Typography 
        variant="h6" 
        sx={{ 
          mb: 1, 
          fontWeight: 600,
          color: 'text.primary',
        }}
      >
        Upload RFP Document
      </Typography>
      <Typography 
        variant="body2" 
        sx={{ 
          mb: 3,
          color: 'text.secondary',
        }}
      >
        Upload your RFP document to extract eligibility and evaluation criteria automatically.
      </Typography>

      <FileUpload
        onFileSelect={handleFileSelect}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.ppt,.pptx"
        maxSize={MAX_FILE_SIZE}
        multiple
        label="Upload RFP Document"
        disabled={uploading || isAnalyzing || isLoadingDocuments}
        helperText="Supported formats: PDF, Word (.doc, .docx), Excel (.xls, .xlsx), Text (.txt), PowerPoint (.ppt, .pptx). Maximum file size: 10 MB"
        onValidationError={(error) => showError(error)}
      />

      {/* STEP 1: Show upload progress indicator */}
      {uploading && uploadingFiles.length > 0 && (
        <Box 
          sx={{ 
            width: '100%', 
            mt: 2,
            p: 3,
            bgcolor: 'primary.lighter',
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'primary.main',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <CircularProgress size={24} sx={{ color: 'primary.main' }} />
              <Typography variant="body1" sx={{ fontWeight: 600, color: 'text.primary' }}>
                Uploading document...
              </Typography>
            </Box>
          </Box>
          <LinearProgress 
            sx={{ 
              height: 8, 
              borderRadius: 4,
              bgcolor: 'grey.200',
              '& .MuiLinearProgress-bar': {
                borderRadius: 4,
              },
            }} 
          />
          <Box sx={{ mt: 2 }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
              Files: {uploadingFiles.map(f => f.name).join(', ')}
            </Typography>
          </Box>
        </Box>
      )}

      {/* STEP 2 & 3: Show analyzing indicator during extraction */}
      {isAnalyzing && !uploading && (
        <Box 
          sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: 2, 
            mt: 2, 
            py: 3,
            px: 3,
            bgcolor: 'info.lighter',
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'info.main',
          }}
        >
          <CircularProgress size={24} sx={{ color: 'info.main' }} />
          <Typography variant="body1" sx={{ fontWeight: 600, color: 'text.primary' }}>
            Analyzing document and extracting criteria...
          </Typography>
        </Box>
      )}

      {/* STEP 4: Show documents and criteria only after extraction completes or if already completed */}
      {/* Hide all sections during uploading or analyzing */}
      {!uploading && !isAnalyzing && extractionCompleted && documents.length > 0 && (
        <>
          <DocumentList
            documents={documents.map((doc) => ({
              id: doc.id,
              name: doc.name,
              size: doc.size,
              type: doc.type,
              file: doc.file,
              uploaded_by_name: doc.uploaded_by_name,
              created_at: doc.created_at,
              url: doc.url,
            }))}
            downloadingDocumentId={downloadingDocumentId}
            viewingDocumentId={viewingDocumentId}
            onDelete={handleDeleteClick}
            hideDelete={isPanelMember}
            onView={async (_index, doc) => {
              if (!projectId) {
                showError('Project ID is missing. Cannot open document.');
                return;
              }
              
              if (!('id' in doc) || !doc.id || typeof doc.id !== 'string') {
                showError('Document ID is missing. Cannot open document.');
                return;
              }

              const docId = doc.id;
              
              // Set loading state to show spinner
              setViewingDocumentId(docId);
              
              try {
                // Download the document as a blob
                const blob = await documentService.downloadDocument(projectId, doc.id);
                
                // Create blob URL
                const blobUrl = URL.createObjectURL(blob);
                
                // Determine content type from blob
                const contentType = blob.type || 'application/octet-stream';
                
                // Determine if the file can be viewed in browser (PDF, images, text files)
                const viewableTypes = [
                  'application/pdf',
                  'image/',
                  'text/',
                  'application/json',
                ];
                const canViewInBrowser = viewableTypes.some(type => contentType.includes(type));
                
                if (canViewInBrowser) {
                  // Open in new tab for viewable types
                  window.open(blobUrl, '_blank');
                } else {
                  // For non-viewable types (like Word docs), trigger download
                  const link = document.createElement('a');
                  link.href = blobUrl;
                  link.download = doc.name || 'document';
                  link.style.display = 'none';
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                }
                
                // Clean up blob URL after a delay
                setTimeout(() => {
                  URL.revokeObjectURL(blobUrl);
                }, 1000);
              } catch (error: any) {
                const errorMessage = error?.response?.data?.message || error?.message || 'Failed to open document. Please try again.';
                showError(errorMessage);
              } finally {
                // Clear loading state
                setViewingDocumentId(null);
              }
            }}
            title="Uploaded Document"
          />

          <Box 
            sx={{ 
              display: 'flex', 
              flexDirection: 'column', 
              gap: 2, 
              mt: 4,
              p: 3,
              bgcolor: 'grey.50',
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Typography 
              variant="subtitle1" 
              sx={{ 
                mb: 1,
                fontWeight: 600,
                color: 'text.primary',
              }}
            >
              Extracted Criteria
            </Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box 
                sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between', 
                  p: 2,
                  bgcolor: 'background.paper',
                  borderRadius: 1.5,
                  border: '1px solid',
                  borderColor: 'divider',
                  transition: 'all 0.2s ease-in-out',
                  '&:hover': {
                    borderColor: 'primary.main',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
                  },
                }}
              >
                <Box>
                  <Typography variant="body1" sx={{ fontWeight: 600, color: 'text.primary', mb: 0.5 }}>
                    Eligibility Criteria
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {eligibilityCriteria.length} criteria extracted
                  </Typography>
                </Box>
                <MuiButton
                  variant="outlined"
                  startIcon={<VisibilityIcon />}
                  onClick={() => setEligibilityModalOpen(true)}
                  sx={{ 
                    textTransform: 'none',
                    borderColor: 'grey.300',
                    color: 'text.primary',
                    fontWeight: 500,
                    px: 2.5,
                    '&:hover': {
                      borderColor: 'primary.main',
                      bgcolor: 'primary.lighter',
                    },
                  }}
                >
                  View
                </MuiButton>
              </Box>

              <Box 
                sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between', 
                  p: 2,
                  bgcolor: 'background.paper',
                  borderRadius: 1.5,
                  border: '1px solid',
                  borderColor: 'divider',
                  transition: 'all 0.2s ease-in-out',
                  '&:hover': {
                    borderColor: 'primary.main',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
                  },
                }}
              >
                <Box>
                  <Typography variant="body1" sx={{ fontWeight: 600, color: 'text.primary', mb: 0.5 }}>
                    Evaluation Criteria
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {evaluationCriteria.length} criteria extracted
                  </Typography>
                </Box>
                <MuiButton
                  variant="outlined"
                  startIcon={<VisibilityIcon />}
                  onClick={() => setEvaluationModalOpen(true)}
                  sx={{ 
                    textTransform: 'none',
                    borderColor: 'grey.300',
                    color: 'text.primary',
                    fontWeight: 500,
                    px: 2.5,
                    '&:hover': {
                      borderColor: 'primary.main',
                      bgcolor: 'primary.lighter',
                    },
                  }}
                >
                  View
                </MuiButton>
              </Box>

              <Box 
                sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between', 
                  p: 2,
                  bgcolor: 'background.paper',
                  borderRadius: 1.5,
                  border: '1px solid',
                  borderColor: 'divider',
                  transition: 'all 0.2s ease-in-out',
                  '&:hover': {
                    borderColor: 'primary.main',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
                  },
                }}
              >
                <Box>
                  <Typography variant="body1" sx={{ fontWeight: 600, color: 'text.primary', mb: 0.5 }}>
                    Score Criteria
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {scoreCriteria.length} criteria extracted
                  </Typography>
                </Box>
                <MuiButton
                  variant="outlined"
                  startIcon={<VisibilityIcon />}
                  onClick={() => setScoreModalOpen(true)}
                  disabled={scoreCriteria.length === 0}
                  sx={{ 
                    textTransform: 'none',
                    borderColor: 'grey.300',
                    color: 'text.primary',
                    fontWeight: 500,
                    px: 2.5,
                    '&:hover': {
                      borderColor: 'primary.main',
                      bgcolor: 'primary.lighter',
                    },
                    '&.Mui-disabled': {
                      borderColor: 'grey.300',
                      color: 'text.disabled',
                    },
                  }}
                >
                  View
                </MuiButton>
              </Box>
            </Box>
          </Box>
        </>
      )}

      <CriteriaModal
        open={eligibilityModalOpen}
        onClose={() => setEligibilityModalOpen(false)}
        title="Eligibility Criteria"
        criteria={eligibilityCriteria}
        onSave={undefined}
        editable={false}
      />

      <CriteriaModal
        open={evaluationModalOpen}
        onClose={() => setEvaluationModalOpen(false)}
        title="Evaluation Criteria"
        criteria={evaluationCriteria}
        onSave={undefined}
        editable={false}
      />

      <CriteriaModal
        open={scoreModalOpen}
        onClose={() => setScoreModalOpen(false)}
        title="Score Criteria"
        criteria={scoreCriteria.filter(
          (criterion) => 
            criterion.name !== 'Scoring Formulas' && 
            criterion.name !== 'Additional Rules'
        )}
        onSave={undefined}
        editable={false}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteConfirmationOpen}
        onClose={handleCancelDelete}
        onConfirm={handleConfirmDelete}
        title="Delete Document"
        confirmText="Delete"
        cancelText="Cancel"
        loading={isDeleting}
        maxWidth="sm"
      >
        <Box sx={{ py: 2 }}>
          <Typography variant="body1" paragraph>
            Are you sure you want to delete this document? This action cannot be undone.
          </Typography>
          {documentToDeleteIndex !== null && documents[documentToDeleteIndex] && (
            <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
              Document: <strong>{documents[documentToDeleteIndex].name}</strong>
            </Typography>
          )}
        </Box>
      </Dialog>
    </Box>
  );
};

export default UploadRfpDocumentStep;
