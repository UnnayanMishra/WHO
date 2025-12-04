/**
 * DocumentList Component
 * Displays a list of uploaded documents with view and delete functionality in tabular format
 */
import React from 'react';
import { 
  Box, 
  Typography, 
  IconButton, 
  Paper, 
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
} from '@mui/material';
import { Delete as DeleteIcon, Description as DescriptionIcon, Visibility as VisibilityIcon, Download as DownloadIcon } from '@mui/icons-material';
import { CircularProgress } from '@mui/material';
import { UploadedFile } from '@components/wrappers';
import { UploadedDocument } from '../../types/project.types';

type DocumentItem = UploadedFile | UploadedDocument;

/**
 * Props for DocumentList component
 */
interface DocumentListProps {
  /**
   * Array of uploaded files (can be UploadedFile or UploadedDocument)
   */
  documents: DocumentItem[];
  /**
   * Handler for deleting a document
   */
  onDelete?: (index: number) => void;
  /**
   * Handler for viewing a document
   */
  onView?: (index: number, document: DocumentItem) => void;
  /**
   * Handler for downloading a document
   */
  onDownload?: (index: number, document: DocumentItem) => void;
  /**
   * ID of the document currently being downloaded (to show loader)
   */
  downloadingDocumentId?: string | null;
  /**
   * ID of the document currently being viewed (to show loader)
   */
  viewingDocumentId?: string | null;
  /**
   * Whether delete is disabled
   */
  disabled?: boolean;
  /**
   * Whether to hide the delete button (for Panel Members)
   */
  hideDelete?: boolean;
  /**
   * Title for the document list
   */
  title?: string;
}

/**
 * DocumentList Component
 * @param props - Component props
 * @returns JSX Element
 */
export const DocumentList: React.FC<DocumentListProps> = ({
  documents,
  onDelete,
  onView,
  onDownload,
  downloadingDocumentId = null,
  viewingDocumentId = null,
  disabled = false,
  hideDelete = false,
  title,
}) => {
  if (documents.length === 0) {
    return null;
  }

  /**
   * Formats file size to human readable format
   */
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  /**
   * Formats date and time from ISO string
   */
  const formatDateTime = (dateString?: string): string => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      return date.toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'N/A';
    }
  };

  /**
   * Handles view action - opens document in new tab if URL is available
   */
  const handleView = (index: number, doc: DocumentItem) => {
    if (onView) {
      onView(index, doc);
    } else if ('url' in doc && doc.url) {
      // If URL is available, open in new tab
      window.open(doc.url, '_blank');
    } else if ('file' in doc && doc.file) {
      // If file object is available, create object URL
      const url = URL.createObjectURL(doc.file);
      window.open(url, '_blank');
      // Clean up the URL after a delay
      setTimeout(() => URL.revokeObjectURL(url), 100);
    }
  };

  return (
    <Box sx={{ mt: 3 }}>
      {title && (
        <Typography 
          variant="subtitle1" 
          sx={{ 
            mb: 3, 
            fontWeight: 600,
            color: 'text.primary',
          }}
        >
          {title} ({documents.length})
        </Typography>
      )}
      <TableContainer 
        component={Paper} 
        elevation={0}
        sx={{
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 2,
          overflow: 'hidden',
        }}
      >
        <Table sx={{ minWidth: 650 }} aria-label="documents table">
          <TableHead>
            <TableRow sx={{ bgcolor: 'grey.50' }}>
              <TableCell sx={{ fontWeight: 600, color: 'text.primary', py: 2 }}>File Name</TableCell>
              <TableCell sx={{ fontWeight: 600, color: 'text.primary', py: 2 }}>Uploaded Date & Time</TableCell>
              <TableCell sx={{ fontWeight: 600, color: 'text.primary', py: 2 }}>Uploaded By</TableCell>
              <TableCell sx={{ fontWeight: 600, color: 'text.primary', py: 2 }}>File Size</TableCell>
              <TableCell align="center" sx={{ fontWeight: 600, color: 'text.primary', py: 2 }}>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {documents.map((doc, index) => {
              const docId = 'id' in doc ? doc.id : doc.name;
              const docName = doc.name;
              const docSize = doc.size;
              const uploadedByName = 'uploaded_by_name' in doc ? doc.uploaded_by_name : 'N/A';
              const createdAt = 'created_at' in doc ? doc.created_at : undefined;
              
              return (
                <TableRow
                  key={docId || index}
                  sx={{
                    transition: 'background-color 0.2s ease-in-out',
                    '&:hover': {
                      backgroundColor: 'action.hover',
                    },
                    '&:last-child td': {
                      borderBottom: 'none',
                    },
                  }}
                >
                  {/* File Name */}
                  <TableCell sx={{ py: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <DescriptionIcon sx={{ color: 'primary.main', fontSize: 20 }} />
                      <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary' }}>
                        {docName}
                      </Typography>
                    </Box>
                  </TableCell>

                  {/* Uploaded Date and Time */}
                  <TableCell sx={{ py: 2 }}>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {formatDateTime(createdAt)}
                    </Typography>
                  </TableCell>

                  {/* Uploaded By */}
                  <TableCell sx={{ py: 2 }}>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {uploadedByName}
                    </Typography>
                  </TableCell>

                  {/* File Size */}
                  <TableCell sx={{ py: 2 }}>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {formatFileSize(docSize)}
                    </Typography>
                  </TableCell>

                  {/* Actions */}
                  <TableCell align="center" sx={{ py: 2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}>
                      <Tooltip title={viewingDocumentId === docId ? 'Opening document...' : 'View document'} arrow>
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() => handleView(index, doc)}
                          disabled={viewingDocumentId === docId || downloadingDocumentId === docId}
                          sx={{
                            '&:hover': {
                              backgroundColor: 'primary.lighter',
                            },
                          }}
                        >
                          {viewingDocumentId === docId ? (
                            <CircularProgress size={16} sx={{ color: 'primary.main' }} />
                          ) : (
                            <VisibilityIcon fontSize="small" />
                          )}
                        </IconButton>
                      </Tooltip>
                      {onDownload && (
                        <Tooltip title="Download document" arrow>
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => onDownload(index, doc)}
                            disabled={downloadingDocumentId === docId}
                            sx={{
                              '&:hover': {
                                backgroundColor: 'primary.lighter',
                              },
                            }}
                          >
                            {downloadingDocumentId === docId ? (
                              <CircularProgress size={16} sx={{ color: 'primary.main' }} />
                            ) : (
                              <DownloadIcon fontSize="small" />
                            )}
                          </IconButton>
                        </Tooltip>
                      )}
                      {onDelete && !hideDelete && (
                        <Tooltip title="Delete document" arrow>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => onDelete(index)}
                            disabled={disabled}
                            sx={{
                              '&:hover': {
                                backgroundColor: 'error.lighter',
                              },
                            }}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default DocumentList;

