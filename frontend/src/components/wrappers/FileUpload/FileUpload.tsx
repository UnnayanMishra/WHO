/**
 * Custom FileUpload component
 * Drag and drop file upload with click to browse
 */
import React, { useRef, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  FormHelperText,
  Button as MuiButton,
} from '@mui/material';
import { CloudUpload } from '@mui/icons-material';
import { FileUploadProps } from './FileUpload.types';
import { validateFile } from '@utils/validators';

/**
 * FileUpload component with drag and drop support
 * @param props - FileUpload properties
 * @returns JSX Element
 */
export const FileUpload: React.FC<FileUploadProps> = ({
  onFileSelect,
  accept,
  maxSize,
  multiple = false,
  disabled = false,
  helperText,
  error = false,
  onValidationError,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string>('');

  /**
   * Handles file selection with validation
   */
  const handleFileSelect = (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const fileArray = Array.from(files);
    const validFiles: File[] = [];
    const errors: string[] = [];

    // Validate each file
    fileArray.forEach((file) => {
      const validation = validateFile(file, maxSize);
      if (validation.isValid) {
        validFiles.push(file);
      } else {
        errors.push(`${file.name}: ${validation.message}`);
      }
    });

    // Show validation errors if any
    if (errors.length > 0) {
      const errorMessage = errors.join('; ');
      setValidationError(errorMessage);
      if (onValidationError) {
        onValidationError(errorMessage);
      }
    } else {
      setValidationError('');
    }

    // Only call onFileSelect with valid files
    if (validFiles.length > 0) {
      onFileSelect(validFiles);
    }
  };

  /**
   * Handles click to browse
   */
  const handleClick = () => {
    if (!disabled) {
      fileInputRef.current?.click();
    }
  };

  /**
   * Handles file input change
   */
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFileSelect(e.target.files);
    // Reset input to allow selecting the same file again
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  /**
   * Handles drag over
   */
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  /**
   * Handles drag leave
   */
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  /**
   * Handles drop
   */
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (!disabled) {
      handleFileSelect(e.dataTransfer.files);
    }
  };

  return (
    <Box>
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleFileChange}
        style={{ display: 'none' }}
        disabled={disabled}
      />
      <Paper
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={handleClick}
        sx={{
          p: 4,
          border: '2px dashed',
          borderColor: error
            ? 'error.main'
            : isDragging
            ? 'primary.main'
            : 'grey.300',
          borderRadius: 2,
          textAlign: 'center',
          cursor: disabled ? 'not-allowed' : 'pointer',
          bgcolor: isDragging ? 'action.hover' : 'background.paper',
          transition: 'all 0.2s ease-in-out',
          '&:hover': {
            borderColor: disabled ? 'grey.300' : 'primary.main',
            bgcolor: disabled ? 'background.paper' : 'action.hover',
          },
        }}
      >
        <CloudUpload
          sx={{
            fontSize: 48,
            color: disabled ? 'grey.400' : 'primary.main',
            mb: 2,
          }}
        />
        <Typography variant="body1" sx={{ mb: 1 }}>
          Drag and drop the file or
        </Typography>
        <MuiButton
          component="span"
          variant="text"
          sx={{
            textDecoration: 'underline',
            color: 'primary.main',
            textTransform: 'none',
            '&:hover': {
              textDecoration: 'underline',
            },
          }}
          disabled={disabled}
        >
          Click here to browse
        </MuiButton>
      </Paper>
      {(helperText || validationError) && (
        <FormHelperText error={error || !!validationError} sx={{ mt: 1 }}>
          {validationError || helperText}
        </FormHelperText>
      )}
    </Box>
  );
};

export default FileUpload;

