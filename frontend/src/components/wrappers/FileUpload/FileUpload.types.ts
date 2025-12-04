/**
 * Type definitions for FileUpload component
 */

export interface UploadedFile {
  /**
   * File name
   */
  name: string;
  /**
   * File size in bytes
   */
  size: number;
  /**
   * File type/MIME type
   */
  type: string;
  /**
   * File object
   */
  file: File;
  /**
   * Optional file ID
   */
  id?: string;
}

export interface FileUploadProps {
  /**
   * Callback when files are selected/uploaded
   */
  onFileSelect: (files: File[]) => void;
  /**
   * Accepted file types (e.g., '.pdf,.doc,.docx')
   */
  accept?: string;
  /**
   * Maximum file size in bytes
   */
  maxSize?: number;
  /**
   * Whether multiple files can be selected
   */
  multiple?: boolean;
  /**
   * Custom label text
   */
  label?: string;
  /**
   * Whether the upload is disabled
   */
  disabled?: boolean;
  /**
   * Helper text to display
   */
  helperText?: string;
  /**
   * Error state
   */
  error?: boolean;
  /**
   * Callback when validation error occurs
   */
  onValidationError?: (error: string) => void;
}

