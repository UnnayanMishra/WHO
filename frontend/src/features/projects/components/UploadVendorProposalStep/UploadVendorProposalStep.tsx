/**
 * UploadVendorProposalStep Component
 * Step 3: Upload Vendor Proposal
 */
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Box, Typography, TextField as MuiTextField, Chip, Paper, Button as MuiButton, IconButton, Autocomplete as MuiAutocomplete, AutocompleteRenderInputParams, Dialog as MuiDialog, DialogContent, Divider, Tooltip } from '@mui/material';
import { TextField, Dialog } from '@components/wrappers';
import { ProjectFormValues } from '../../types/project.types';
import { Delete as DeleteIcon, Info as InfoIcon, CloudUpload as CloudUploadIcon, Visibility as VisibilityIcon } from '@mui/icons-material';
import { vendorService, VendorApiResponse, VendorProposal } from '../../services/vendor.service';
import { AutocompleteOption } from '@components/wrappers/Autocomplete';
import { tagService } from '../../../tag/services/tag.service';
import { Tag } from '../../../tag/types/tag.types';
import { useNotification } from '@hooks/useNotification';
import { documentService } from '../../services/document.service';
import { LinearProgress, CircularProgress } from '@mui/material';
import { StatusChip } from '@components/common';

/**
 * Props for UploadVendorProposalStep component
 */
interface UploadVendorProposalStepProps {
  /**
   * Form values
   */
  values: ProjectFormValues;
  /**
   * Handler for values change
   */
  onChange: (values: Partial<ProjectFormValues>) => void;
  /**
   * Project ID (required for fetching vendors)
   */
  projectId?: string;
  /**
   * Callback to expose the run eligibility test handler to parent
   */
  onRunEligibilityTestReady?: (handler: () => Promise<void>, isRunning: boolean, isDisabled: boolean) => void;
  /**
   * Eligibility results from API
   */
  eligibilityResults?: any;
}

/**
 * UploadVendorProposalStep Component
 * @param props - Component props
 * @returns JSX Element
 */
export const UploadVendorProposalStep: React.FC<UploadVendorProposalStepProps> = ({
  values,
  onChange,
  projectId,
  onRunEligibilityTestReady,
  eligibilityResults,
}) => {
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [vendorSearchQuery, setVendorSearchQuery] = useState('');
  const [vendorTags, setVendorTags] = useState<string | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [vendorsList, setVendorsList] = useState<VendorApiResponse[]>([]);
  const [vendorsLoading, setVendorsLoading] = useState(false);
  const [vendorsError, setVendorsError] = useState<string | null>(null);
  const [isCreatingVendor, setIsCreatingVendor] = useState(false);
  const [pendingVendorName, setPendingVendorName] = useState<string>('');
  const [tagsList, setTagsList] = useState<Tag[]>([]);
  const [tagsLoading, setTagsLoading] = useState(false);
  const [tagSearchQuery, setTagSearchQuery] = useState('');
  const [pendingTagName, setPendingTagName] = useState<string>('');
  const isProcessingVendorBlurRef = useRef(false);
  const isProcessingTagBlurRef = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [uploadingFiles, setUploadingFiles] = useState<File[]>([]);
  const [currentUploadingFile, setCurrentUploadingFile] = useState<File | null>(null);
  const [currentFileProgress, setCurrentFileProgress] = useState(0);
  const [vendorProposals, setVendorProposals] = useState<VendorProposal[]>([]);
  const [proposalsLoading, setProposalsLoading] = useState(false);
  const [hasFetchedProposals, setHasFetchedProposals] = useState(false);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [proposalToDelete, setProposalToDelete] = useState<VendorProposal | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [viewingProposalId, setViewingProposalId] = useState<string | null>(null);
  const [downloadingProposalId, setDownloadingProposalId] = useState<string | null>(null);
  const [runningEligibilityTest, setRunningEligibilityTest] = useState(false);
  const [processingMessage, setProcessingMessage] = useState<string>('');
  // Store eligibility results mapped by vendor_name for display in proposal list
  // Only populated from API response - no static data
  const [eligibilityResultsByVendor, setEligibilityResultsByVendor] = useState<Record<string, {
    status: 'passed' | 'failed' | 'pending';
    failure_reasons: string | null;
  }>>({});

  const { showSuccess, showError } = useNotification();
  const vendors = values.vendors || [];

  // Maximum file size: 10 MB
  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB in bytes
  // Supported file formats
  const SUPPORTED_FORMATS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.ppt', '.pptx'];

  /**
   * Fetches vendors list (can be called to refresh)
   */
  const fetchVendors = useCallback(async () => {
    if (!projectId) return;
    
    setVendorsLoading(true);
    setVendorsError(null);
    try {
      const vendorsData = await vendorService.listVendors(projectId);
      setVendorsList(vendorsData);
    } catch (error: any) {
      setVendorsError('Failed to load vendors');
    } finally {
      setVendorsLoading(false);
    }
  }, [projectId]);

  /**
   * Fetches vendors list when projectId is available
   */
  useEffect(() => {
    if (projectId) {
      fetchVendors();
    }
  }, [projectId, fetchVendors]);

  /**
   * Auto-fetch proposals when vendors are loaded
   */
  useEffect(() => {
    if (projectId && vendorsList.length > 0 && !hasFetchedProposals) {
      fetchAllVendorProposals();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, vendorsList.length, hasFetchedProposals]);

  /**
   * Process eligibility results from parent component
   */
  useEffect(() => {
    if (eligibilityResults) {
      console.log('Processing eligibility results:', eligibilityResults);

      const eligibilityMap: Record<string, {
        status: 'passed' | 'failed' | 'pending';
        failure_reasons: any;
      }> = {};

      // Handle both response structures: test_summaries (new) or vendors (old)
      const summaries = eligibilityResults.test_summaries || eligibilityResults.vendors;

      if (summaries && Array.isArray(summaries)) {
        console.log('Found summaries:', summaries);

        summaries.forEach((vendorResult: any) => {
          const vendorName = vendorResult.vendor_name;
          console.log(`Processing vendor: ${vendorName}, status: ${vendorResult.eligibility_status}`);

          eligibilityMap[vendorName] = {
            status: vendorResult.eligibility_status || 'pending',
            failure_reasons: vendorResult.failure_reasons || null,
          };
        });

        console.log('Final eligibility map:', eligibilityMap);
        setEligibilityResultsByVendor(eligibilityMap);
      } else {
        console.log('No summaries found in eligibility results');
      }
    }
  }, [eligibilityResults]);

  /**
   * Fetches tags from server with search query
   */
  const fetchTags = useCallback(async (searchQuery: string = '') => {
    setTagsLoading(true);
    try {
      // Pass search query to API for server-side filtering
      const tagsData = await tagService.getAll({
        page: 1,
        page_size: 50,
        sort_by: 'name',
        sort_order: 'asc',
        search: searchQuery.trim(), // Server-side search
      } as any);
      setTagsList(tagsData);
    } catch (error: any) {
      // Error handled silently
    } finally {
      setTagsLoading(false);
    }
  }, []);

  /**
   * Fetches tags list on component mount (initial load with empty search)
   */
  useEffect(() => {
    fetchTags('');
  }, [fetchTags]);

  /**
   * Debounced search effect - fetches tags from server when user types
   */
  useEffect(() => {
    // Debounce the search to avoid too many API calls
    const timeoutId = setTimeout(() => {
      if (tagSearchQuery !== undefined) {
        fetchTags(tagSearchQuery);
      }
    }, 300); // 300ms debounce delay

    return () => clearTimeout(timeoutId);
  }, [tagSearchQuery, fetchTags]);

  /**
   * Converts tags list to Autocomplete options
   */
  const tagOptions: AutocompleteOption[] = tagsList.map((tag) => ({
    value: tag.name,
    label: tag.name,
  }));

  // No client-side filtering needed - server handles it
  const filteredTagOptions = tagOptions;

  /**
   * Handles tag selection from dropdown (single tag)
   */
  const handleTagChange = (_event: any, newValue: string | AutocompleteOption | null) => {
    if (newValue && typeof newValue === 'object' && 'value' in newValue) {
      // Tag selected from dropdown
      setVendorTags(newValue.value as string);
      setPendingTagName(''); // Clear pending since tag was selected
      setTagSearchQuery(newValue.label || '');
    } else if (typeof newValue === 'string') {
      // User typed something, but don't create yet - wait for blur
      setPendingTagName(newValue);
    } else {
      // Cleared selection
      setVendorTags(null);
      setPendingTagName('');
      setTagSearchQuery('');
    }
  };

  /**
   * Handles automatic tag creation when a new tag name is entered and user clicks outside
   */
  const handleTagCreated = async (tagName: string) => {
    if (!tagName || !tagName.trim()) return;
    
    const trimmedName = tagName.trim();
    
    // First, search for the tag on server to check if it exists
    try {
      const searchResults = await tagService.getAll({
        page: 1,
        page_size: 10,
        search: trimmedName,
      } as any);
      
      // Check if exact match exists (case-insensitive)
      const existingTag = searchResults.find(
        t => t.name.toLowerCase() === trimmedName.toLowerCase()
      );
      
      if (existingTag) {
        // Tag exists, set it as selected tag
        setVendorTags(existingTag.name);
        setPendingTagName('');
        setTagSearchQuery(existingTag.name);
        // Refresh tags list to include the found tag
        await fetchTags(tagSearchQuery);
        return;
      }
    } catch (error: any) {
      // If search fails, continue with creation attempt
    }
    
    // Create new tag
    try {
      setTagsLoading(true);
      const newTag = await tagService.create({ name: trimmedName });
      // Refresh tags list to include the newly created tag
      await fetchTags(tagSearchQuery);
      // Set new tag as selected tag
      setVendorTags(newTag.name);
      setPendingTagName('');
      setTagSearchQuery(newTag.name);
      showSuccess(`Tag "${newTag.name}" created successfully`);
    } catch (error: any) {
      const errorMessage = error?.response?.data?.message || error?.message || 'Failed to create tag';
      showError(errorMessage);
    } finally {
      setTagsLoading(false);
    }
  };

  /**
   * Fetches proposals for all vendors
   */
  const fetchAllVendorProposals = async () => {
    if (!projectId || vendorsList.length === 0) return;
    
    setProposalsLoading(true);
    setHasFetchedProposals(true);
    try {
      // Fetch proposals for all vendors in parallel
      const proposalPromises = vendorsList.map(vendor => 
        vendorService.listVendorProposals(vendor.id)
      );
      
      const allProposalsArrays = await Promise.all(proposalPromises);
      
      // Flatten all proposals into a single array
      const allProposals = allProposalsArrays.flat();
      
      setVendorProposals(allProposals);
    } catch (error: any) {
      // Error handled silently
    } finally {
      setProposalsLoading(false);
    }
  };

  /**
   * Converts vendors list to Autocomplete options
   */
  const vendorOptions: AutocompleteOption[] = vendorsList.map((vendor) => ({
    value: vendor.id,
    label: vendor.vendor_name,
  }));

  /**
   * Filters vendors based on search query
   */
  const filteredVendorOptions = vendorSearchQuery
    ? vendorOptions.filter((option) =>
        option.label.toLowerCase().includes(vendorSearchQuery.toLowerCase())
      )
    : vendorOptions;

  /**
   * Validates file format and size
   */
  const validateFile = (file: File): { valid: boolean; error?: string } => {
    // Check file size
    if (file.size > MAX_FILE_SIZE) {
      return {
        valid: false,
        error: 'File size exceeds 10 MB limit',
      };
    }

    // Check file format
    const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!SUPPORTED_FORMATS.includes(fileExtension)) {
      return {
        valid: false,
        error: 'Unsupported file type',
      };
    }

    return { valid: true };
  };

  /**
   * Handles file selection for vendor
   */
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    
    if (files.length === 0) return;

    // Validate all files
    const validationResults = files.map((file) => ({
      file,
      validation: validateFile(file),
    }));

    // Check for validation errors
    const errors = validationResults.filter((result) => !result.validation.valid);
    if (errors.length > 0) {
      errors.forEach((error) => {
        showError(error.validation.error || 'Invalid file');
      });
      // Clear the input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    // All files are valid, add them to the list
    setUploadedFiles((prev) => [...prev, ...files]);
    
    // Clear the input to allow selecting the same file again if needed
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  /**
   * Removes a file from the upload list
   */
  const handleRemoveFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  /**
   * Handles click on upload area
   */
  const handleUploadAreaClick = () => {
    fileInputRef.current?.click();
  };

  /**
   * Handles uploading documents for a vendor
   */
  const handleUploadDocuments = async () => {
    if (!selectedVendorId || !projectId || uploadedFiles.length === 0) return;

    // Find the selected vendor from the list
    const selectedVendor = vendorsList.find((v) => v.id === selectedVendorId);
    if (!selectedVendor) return;

    // Validate tag is provided
    if (!vendorTags || !vendorTags.trim()) {
      showError('Please select or create a tag before uploading documents');
      return;
    }

    setUploading(true);
    setUploadingFiles([...uploadedFiles]);
    setUploadProgress({});
    setCurrentFileProgress(0);

    try {
      // Upload files sequentially to show progress for each file
      const results = [];
      
      for (let index = 0; index < uploadedFiles.length; index++) {
        const file = uploadedFiles[index];
        const fileId = `${file.name}-${index}`;
        
        // Set current uploading file
        setCurrentUploadingFile(file);
        setCurrentFileProgress(0);
        
        // Initialize progress for this file
        setUploadProgress((prev) => ({ ...prev, [fileId]: 0 }));

        // Upload single file with progress tracking
        const onProgress = (progress: number) => {
          setCurrentFileProgress(progress);
          setUploadProgress((prev) => ({ ...prev, [fileId]: progress }));
        };

        try {
          // Get tag ID for existing tag or new tag name
          const selectedTagName = vendorTags.trim();
          const tagIds: string[] = [];
          const newTagNames: string[] = [];
          
          const existingTag = tagsList.find(t => t.name.toLowerCase() === selectedTagName.toLowerCase());
          if (existingTag) {
            tagIds.push(existingTag.id);
          } else {
            // Tag doesn't exist in tagsList, treat as new tag
            newTagNames.push(selectedTagName);
          }
          
          const result = await documentService.uploadProposal(
            projectId,
            selectedVendorId,
            [file],
            tagIds.length > 0 ? tagIds : undefined, // Send tag IDs if any
            newTagNames.length > 0 ? newTagNames : undefined, // Send new tag names if any
            undefined, // sharepoint_url
            onProgress // onUploadProgress
          );
          
          // Set progress to 100% on success
          setCurrentFileProgress(100);
          setUploadProgress((prev) => ({ ...prev, [fileId]: 100 }));
          
          results.push({ file, success: true, result });
        } catch (error: any) {
          setCurrentFileProgress(-1);
          setUploadProgress((prev) => ({ ...prev, [fileId]: -1 })); // -1 indicates error
          results.push({ file, success: false, error });
        }
      }
      
      // Clear current uploading file
      setCurrentUploadingFile(null);
      
      // Check for failures
      const failures = results.filter((r) => !r.success);
      if (failures.length > 0) {
        showError(`${failures.length} file(s) failed to upload`);
      }

      const successes = results.filter((r) => r.success);
      if (successes.length > 0) {
        showSuccess(`Successfully uploaded ${successes.length} file(s)`);
        
        // Fetch all vendor proposals after successful upload
        await fetchAllVendorProposals();

        // Reset form
        setSelectedVendorId('');
        setVendorSearchQuery('');
        setVendorTags(null);
        setTagSearchQuery('');
        setUploadedFiles([]);
        setUploadProgress({});
      }
    } catch (error: any) {
      showError(`Failed to upload documents: ${error?.response?.data?.message || error?.message || 'Unknown error'}`);
    } finally {
      setUploading(false);
      setUploadingFiles([]);
      setCurrentUploadingFile(null);
      setCurrentFileProgress(0);
      // Clear progress after a delay
      setTimeout(() => {
        setUploadProgress({});
      }, 2000);
    }
  };

  /**
   * Handles automatic vendor creation when a new vendor name is entered
   */
  const handleVendorCreated = async (vendorName: string) => {
    if (!projectId || !vendorName || !vendorName.trim()) return;
    
    // Check if vendor already exists
    const existingVendor = vendorsList.find(
      v => v.vendor_name.toLowerCase() === vendorName.trim().toLowerCase()
    );
    
    if (existingVendor) {
      // Vendor exists, just select it
      setSelectedVendorId(existingVendor.id);
      setVendorSearchQuery(existingVendor.vendor_name);
      return;
    }
    
    // Create new vendor
    setIsCreatingVendor(true);
    try {
      const newVendor = await vendorService.createVendor(projectId, {
        vendor_name: vendorName.trim(),
        contact_email: '',
        contact_phone: '',
      });
      
      // Add the new vendor to the list
      setVendorsList((prev) => [...prev, newVendor]);
      // Automatically select the newly created vendor
      setSelectedVendorId(newVendor.id);
      setVendorSearchQuery(newVendor.vendor_name);
      showSuccess(`Vendor "${newVendor.vendor_name}" created successfully`);
    } catch (error: any) {
      const errorMessage = error?.response?.data?.message || error?.message || 'Failed to create vendor';
      showError(errorMessage);
      // Clear selection on error
      setSelectedVendorId('');
      setVendorSearchQuery('');
    } finally {
      setIsCreatingVendor(false);
    }
  };

  /**
   * Handles viewing a proposal document
   * Uses the new API endpoint: GET /api/v1/download_document/{proposal_id}/{doc_id}
   * Downloads document as blob, creates blob URL, and opens in new browser tab
   */
  const handleViewProposal = async (proposal: VendorProposal) => {
    // Prevent multiple simultaneous view requests for the same proposal
    if (!projectId || viewingProposalId === proposal.id) return;
    
    // Set loading state to show loading indicator in UI
    setViewingProposalId(proposal.id);
    
    // Open a blank window immediately while we're still in user action context
    // This prevents popup blocking by browsers
    const newWindow = window.open('', '_blank');
    
    if (!newWindow) {
      // If popup was blocked immediately, show error and return
      setViewingProposalId(null);
      showError('Please allow popups to view documents');
      return;
    }
    
    // Show loading message in the new window while fetching document
    newWindow.document.write(`
      <html>
        <head><title>Loading...</title></head>
        <body style="display: flex; justify-content: center; align-items: center; height: 100vh; font-family: Arial, sans-serif;">
          <div style="text-align: center;">
            <div style="border: 4px solid #f3f3f3; border-top: 4px solid #3498db; border-radius: 50%; width: 40px; height: 40px; animation: spin 1s linear infinite; margin: 0 auto 20px;"></div>
            <p>Loading document: ${proposal.original_filename}...</p>
          </div>
          <style>
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          </style>
        </body>
      </html>
    `);
    
    try {
      // Call API to download document as blob using the new endpoint
      // API: GET /api/v1/download_document/{proposal_id}/{doc_id}
      // Using proposal.id for both proposal_id and doc_id (each proposal is a document)
      const blob = await vendorService.downloadDocument(proposal.id);
      
      // Create blob URL from the blob object
      // This creates a temporary URL that can be used to access the blob
      // The blob already has the correct content type from the API response
      const blobUrl = URL.createObjectURL(blob);
      
      // Open the document in the new browser tab using the blob URL
      // This will display the document without triggering a download
      newWindow.location.href = blobUrl;
      
      // Show success message to user
      showSuccess(`Opening document: ${proposal.original_filename}`);
      
      // Clean up blob URL after a delay to free up memory
      // Browser needs time to load the document before we revoke the URL
      setTimeout(() => {
        URL.revokeObjectURL(blobUrl);
      }, 1000);
      
    } catch (error: any) {
      // Close the loading window on error
      if (newWindow && !newWindow.closed) {
        newWindow.close();
      }
      
      // Extract error message from response or use default
      const errorMessage = error?.response?.data?.message || 
                          error?.message || 
                          'Failed to open document. Please try again.';
      
      // Show error notification to user
      showError(errorMessage);
      
      // Log error for debugging (optional)
      if (process.env.NODE_ENV === 'development') {
        console.error(`Error viewing proposal document: ${errorMessage}`, error);
      }
    } finally {
      // Always clear loading state, even if there was an error
      setViewingProposalId(null);
    }
  };

  /**
   * Triggers file download
   */
  const triggerDownload = (blobUrl: string, filename: string, _contentType: string) => {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // Clean up blob URL after a short delay
    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 100);
  };

  /**
   * Handles clicking delete button - opens confirmation dialog
   */
  const handleDeleteProposal = (proposal: VendorProposal) => {
    setProposalToDelete(proposal);
    setDeleteConfirmationOpen(true);
  };

  /**
   * Handles canceling delete action
   */
  const handleCancelDelete = () => {
    setDeleteConfirmationOpen(false);
    setProposalToDelete(null);
  };

  /**
   * Handles confirming and executing delete action
   */
  const handleConfirmDelete = async () => {
    if (!projectId || !proposalToDelete) return;
    
    setIsDeleting(true);
    try {
      // Call delete API
      await vendorService.deleteProposal(projectId, proposalToDelete.id);
      
      // Refresh all vendor proposals after successful deletion
      await fetchAllVendorProposals();
        showSuccess(`Deleted proposal: ${proposalToDelete.original_filename}`);
      
      // Close dialog and reset state
      setDeleteConfirmationOpen(false);
      setProposalToDelete(null);
    } catch (error: any) {
      const errorMessage = error?.response?.data?.message || error?.message || 'Unknown error';
      showError(`Failed to delete proposal: ${errorMessage}`);
    } finally {
      setIsDeleting(false);
    }
  };


  /**
   * Handles running eligibility test
   * First extracts RFP document data, then runs eligibility test for all vendors
   */
  const handleRunEligibilityTest = useCallback(async () => {
    if (!projectId || vendorsList.length === 0) {
      showError('Project ID or vendors are missing');
      return;
    }

    setRunningEligibilityTest(true);
    setProcessingMessage('Extracting RFP document data...');

    try {
      // Step 1: Extract RFP document data first
      try {
        await documentService.extractRfpDocument(projectId);
        showSuccess('RFP document data extracted successfully');
      } catch (error: any) {
        const errorMessage = error?.response?.data?.message || error?.message || 'Failed to extract RFP document data';
        showError(`Failed to extract RFP document data: ${errorMessage}`);
        setRunningEligibilityTest(false);
        setProcessingMessage('');
        return;
      }

      // Step 2: Once extraction is successful, run eligibility test for all vendors (bulk)
      setProcessingMessage('Running eligibility test for vendors...');
      let results: Array<{ vendorId: string; status: 'Passed' | 'Failed' | 'Pending'; reason?: string }> = [];
      
      try {
        // Step 1: Run eligibility test for all vendors at once (bulk API)
        // Note: The bulk API runs for all vendors in the project, not per vendor
        await vendorService.runEligibilityTest(projectId, false);

        // Step 2: Get eligibility results for all vendors (bulk API)
        const eligibilityResults = await vendorService.getEligibilityResults(projectId);
        
        // Parse the bulk results - it should contain results for all vendors
        const resultsData = eligibilityResults?.data || eligibilityResults;
        
        // Store eligibility results by vendor_name for display in proposal list
        const eligibilityMap: Record<string, {
          status: 'passed' | 'failed' | 'pending';
          failure_reasons: string | null;
        }> = {};
        
        // The API response structure: { project_id, vendors: [{ vendor_id, vendor_name, eligibility_status, failure_reasons }] }
        let vendorsArray: any[] = [];
        if (resultsData?.vendors && Array.isArray(resultsData.vendors)) {
          vendorsArray = resultsData.vendors;
        } else if (Array.isArray(resultsData)) {
          vendorsArray = resultsData;
        } else if (resultsData && typeof resultsData === 'object' && !resultsData.vendors) {
          // Single result object
          vendorsArray = [resultsData];
        }
        
        // Build eligibility map by vendor_name - ONLY from API response
        vendorsArray.forEach((vendorResult: any) => {
          const vendorName = vendorResult.vendor_name;
          if (vendorName) {
            // Parse eligibility_status: "failed", "passed", or default to "pending"
            const status = vendorResult.eligibility_status?.toLowerCase() || 'pending';
            // Store failure_reasons exactly as from API (can be null, string, or array)
            const failureReasons = vendorResult.failure_reasons !== undefined 
              ? vendorResult.failure_reasons 
              : null;
            
            eligibilityMap[vendorName] = {
              status: status === 'passed' ? 'passed' : status === 'failed' ? 'failed' : 'pending',
              failure_reasons: failureReasons,
            };
          }
        });
        
        setEligibilityResultsByVendor(eligibilityMap);
        
        // Process results for each vendor
        results = vendorsList.map((vendor) => {
          // Find results for this vendor from the bulk response
          // The API might return an array of results or an object with vendor results
          let vendorResult: any = null;
          
          if (Array.isArray(resultsData)) {
            // If results is an array, find the one matching this vendor
            vendorResult = resultsData.find((r: any) => 
              r.vendor_id === vendor.id || 
              r.vendorId === vendor.id ||
              r.vendor_name === vendor.vendor_name
            );
          } else if (resultsData && typeof resultsData === 'object') {
            // Check if it has vendors array
            if (resultsData.vendors && Array.isArray(resultsData.vendors)) {
              vendorResult = resultsData.vendors.find((r: any) => 
                r.vendor_id === vendor.id || 
                r.vendorId === vendor.id ||
                r.vendor_name === vendor.vendor_name
              );
            } else if (resultsData.vendor_id === vendor.id || resultsData.vendorId === vendor.id) {
              vendorResult = resultsData;
            } else if (resultsData[vendor.id]) {
              vendorResult = resultsData[vendor.id];
            } else if (resultsData[vendor.vendor_name]) {
              vendorResult = resultsData[vendor.vendor_name];
            }
          }
          
          // Extract eligibility status from vendor result
          let status: 'Passed' | 'Failed' | 'Pending' = 'Pending';
          let reason: string | undefined;

          if (vendorResult) {
            // Check if response contains eligibility status (API returns lowercase: "passed" or "failed")
            const eligibilityStatus = vendorResult.eligibility_status?.toLowerCase() || vendorResult.status?.toLowerCase();
            if (eligibilityStatus === 'passed' || eligibilityStatus === 'Passed' || vendorResult.passed === true) {
              status = 'Passed';
            } else if (eligibilityStatus === 'failed' || eligibilityStatus === 'Failed' || vendorResult.passed === false) {
              status = 'Failed';
              reason = vendorResult.failure_reasons || vendorResult.reason || vendorResult.failure_reason || vendorResult.message;
            } else if (eligibilityStatus === 'pending' || eligibilityStatus === 'Pending') {
              status = 'Pending';
            } else {
              // If no explicit status, assume pending
              status = 'Pending';
            }
          } else {
            // If no result found for this vendor, assume pending
            status = 'Pending';
          }

          return {
            vendorId: vendor.id,
            status,
            reason,
          };
          });
        } catch (error: any) {
        // If bulk API call fails, mark all vendors as failed
          const errorMessage = error?.response?.data?.message || error?.message || 'Eligibility test failed';
        showError(`Failed to run eligibility test: ${errorMessage}`);
        
        // Mark all vendors as failed
        results = vendorsList.map((vendor) => ({
            vendorId: vendor.id,
          status: 'Failed' as const,
            reason: errorMessage,
        }));
        }

      // Map results back to form vendors by matching IDs
      const updatedVendors = vendors.map((vendor) => {
        const result = results.find((r) => r.vendorId === vendor.id);
        if (result) {
          return {
            ...vendor,
            eligibilityStatus: result.status,
            eligibilityFailureReason: result.reason,
          };
        }
        return vendor;
      });

      onChange({ vendors: updatedVendors });

      const passedCount = results.filter((r) => r.status === 'Passed').length;
      const failedCount = results.filter((r) => r.status === 'Failed').length;

      // Only show success message if all tests passed - don't show message if any test failed
      if (failedCount === 0 && passedCount > 0) {
        showSuccess(`Eligibility test completed successfully for ${passedCount} vendor(s)`);
      }
      // Don't show any message if there are failures
    } catch (error: any) {
      const errorMessage = error?.response?.data?.message || error?.message || 'Failed to run eligibility test';
      showError(errorMessage);
    } finally {
      setRunningEligibilityTest(false);
      setProcessingMessage('');
    }
  }, [projectId, vendorsList, vendors, onChange, showError, showSuccess]);

  /**
   * Expose the handler to parent component
   */
  useEffect(() => {
    if (onRunEligibilityTestReady) {
      const isDisabled = !projectId || vendorsList.length === 0 || vendorProposals.length === 0;
      onRunEligibilityTestReady(handleRunEligibilityTest, runningEligibilityTest, isDisabled);
    }
  }, [onRunEligibilityTestReady, handleRunEligibilityTest, runningEligibilityTest, projectId, vendorsList.length, vendorProposals.length]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography 
          variant="h6" 
          sx={{ 
            mb: 1,
            fontWeight: 600,
            color: 'text.primary',
          }}
        >
          Upload Vendor Proposal
        </Typography>
        <Typography 
          variant="body2" 
          sx={{ 
            color: 'text.secondary',
          }}
        >
          Upload vendor proposals and assign tags for better organization.
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
          <Box sx={{ flex: 1 }}>
            <MuiAutocomplete
              freeSolo
              options={filteredVendorOptions}
              value={selectedVendorId ? filteredVendorOptions.find(opt => opt.value === selectedVendorId) || null : null}
              inputValue={vendorSearchQuery}
              onInputChange={(_event, newInputValue) => {
                setVendorSearchQuery(newInputValue);
                // Store the pending vendor name for blur event
                setPendingVendorName(newInputValue);
              }}
              onChange={(_event, newValue) => {
                if (newValue && typeof newValue === 'object' && 'value' in newValue) {
                  // Existing vendor selected from dropdown
                  setSelectedVendorId(newValue.value as string);
                  setVendorSearchQuery(newValue.label || '');
                  setPendingVendorName(''); // Clear pending since vendor was selected
                } else {
                  // User typed something, but don't create yet - wait for blur
                  // Just update the input value
                  if (typeof newValue === 'string') {
                    setPendingVendorName(newValue);
                  } else {
                    setSelectedVendorId('');
                    setVendorSearchQuery('');
                    setPendingVendorName('');
                  }
                }
              }}
              loading={vendorsLoading || isCreatingVendor}
              disabled={vendorsLoading || isCreatingVendor || !projectId}
              getOptionLabel={(option) => {
                if (typeof option === 'string') {
                  return option;
                }
                return option.label || '';
              }}
              isOptionEqualToValue={(option, value) => {
                if (typeof option === 'string' || typeof value === 'string') {
                  return option === value;
                }
                return option.value === value.value;
              }}
              renderInput={(params: AutocompleteRenderInputParams) => (
                <TextField
                  {...params}
                  label="Vendor Name"
                  placeholder="Search or type to create new vendor"
                  fullWidth
                  error={!!vendorsError}
                  onBlur={async () => {
                    // Prevent multiple simultaneous blur handlers
                    if (isProcessingVendorBlurRef.current) return;
                    
                    // When user clicks outside, check if we need to create a vendor
                    if (pendingVendorName && pendingVendorName.trim() && !selectedVendorId) {
                      isProcessingVendorBlurRef.current = true;
                      const trimmedName = pendingVendorName.trim();
                      
                      try {
                        // Check if it matches an existing vendor (case-insensitive)
                        const matchingVendor = vendorsList.find(
                          v => v.vendor_name.toLowerCase() === trimmedName.toLowerCase()
                        );
                        
                        if (matchingVendor) {
                          // Exact match found, select it
                          setSelectedVendorId(matchingVendor.id);
                          setVendorSearchQuery(matchingVendor.vendor_name);
                          setPendingVendorName('');
                        } else {
                          // No match, create new vendor
                          await handleVendorCreated(trimmedName);
                          setPendingVendorName('');
                        }
                      } finally {
                        // Reset the flag after a short delay to allow state updates to complete
                        setTimeout(() => {
                          isProcessingVendorBlurRef.current = false;
                        }, 100);
                      }
                    }
                  }}
                  helperText={
                    vendorsError
                      ? 'Failed to load vendors'
                      : vendorsLoading || isCreatingVendor
                      ? (isCreatingVendor ? 'Creating vendor...' : 'Loading vendors...')
                      : vendorOptions.length === 0 && !vendorsLoading
                      ? 'Type a vendor name to create one'
                      : 'Type a new vendor name and click outside to create it'
                  }
                />
              )}
              fullWidth
            />
          </Box>
        </Box>

        <MuiAutocomplete
          freeSolo
          options={filteredTagOptions}
          value={vendorTags ? (filteredTagOptions.find(opt => opt.value === vendorTags) || vendorTags) : null}
          inputValue={tagSearchQuery}
          onInputChange={(_event, newInputValue) => {
            setTagSearchQuery(newInputValue);
            // Store the pending tag name for blur event
            setPendingTagName(newInputValue);
          }}
          onChange={handleTagChange}
          loading={tagsLoading}
          getOptionLabel={(option) => {
            if (typeof option === 'string') {
              return option;
            }
            return option.label || '';
          }}
          isOptionEqualToValue={(option, value) => {
            if (typeof option === 'string' || typeof value === 'string') {
              return option === value;
            }
            return option.value === value.value;
          }}
          renderInput={(params: AutocompleteRenderInputParams) => (
            <TextField
              {...params}
              label="Tags"
              placeholder="Search or type to create new tag"
              fullWidth
              onBlur={async () => {
                // Prevent multiple simultaneous blur handlers
                if (isProcessingTagBlurRef.current) return;
                
                // When user clicks outside, check if we need to create a tag
                if (pendingTagName && pendingTagName.trim()) {
                  isProcessingTagBlurRef.current = true;
                  const trimmedName = pendingTagName.trim();
                  
                  try {
                    // If the typed name matches the currently selected tag, no action needed
                    if (vendorTags && vendorTags.toLowerCase() === trimmedName.toLowerCase()) {
                      setPendingTagName('');
                      return;
                    }
                    
                    // Search for the tag on server to check if it exists
                    try {
                      const searchResults = await tagService.getAll({
                        page: 1,
                        page_size: 10,
                        search: trimmedName,
                      } as any);
                      
                      // Check if exact match exists (case-insensitive)
                      const matchingTag = searchResults.find(
                        t => t.name.toLowerCase() === trimmedName.toLowerCase()
                      );
                      
                      if (matchingTag) {
                        // Exact match found, set it as selected tag
                        setVendorTags(matchingTag.name);
                        setTagSearchQuery(matchingTag.name);
                        setPendingTagName('');
                        // Refresh tags list to include the found tag
                        await fetchTags(matchingTag.name);
                      } else {
                        // No match, create new tag
                        await handleTagCreated(trimmedName);
                        setPendingTagName('');
                      }
                    } catch (error: any) {
                      // If search fails, try to create the tag
                      await handleTagCreated(trimmedName);
                      setPendingTagName('');
                    }
                  } finally {
                    // Reset the flag after a short delay to allow state updates to complete
                    setTimeout(() => {
                      isProcessingTagBlurRef.current = false;
                    }, 100);
                  }
                }
              }}
              helperText={
                tagsLoading
                  ? 'Creating tag...'
                  : 'Type a new tag name and click outside to create it'
              }
            />
          )}
          fullWidth
        />

        <Box>
          <Typography variant="body1" sx={{ mb: 2, fontWeight: 500 }}>
            Upload Documents
          </Typography>
          
          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.ppt,.pptx"
            multiple
            onChange={handleFileSelect}
            style={{ display: 'none' }}
          />

          {/* Upload area */}
          <Box
            onClick={handleUploadAreaClick}
            sx={{
              border: '2px dashed',
              borderColor: 'grey.300',
              borderRadius: 2,
              p: 4,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              bgcolor: 'grey.50',
              mb: 2,
              gap: 1.5,
              transition: 'all 0.2s ease-in-out',
              '&:hover': {
                borderColor: 'primary.main',
                bgcolor: 'primary.lighter',
                borderWidth: '2px',
              },
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <CloudUploadIcon sx={{ color: 'primary.main', fontSize: 32 }} />
              <Typography variant="body1" sx={{ color: 'text.primary', fontWeight: 600 }}>
                Click to upload or drag and drop
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
              <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>
                Supported formats: PDF, DOC, DOCX, XLS, XLSX, TXT, PPT, PPTX
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>
                Maximum file size: 10 MB per file
              </Typography>
            </Box>
          </Box>

          {/* Selected files list */}
          {uploadedFiles.length > 0 && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" sx={{ mb: 1, fontWeight: 500 }}>
                Selected Files ({uploadedFiles.length})
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {uploadedFiles.map((file, index) => {
                  const fileId = `${file.name}-${index}`;
                  const progress = uploadProgress[fileId];
                  const isUploading = uploadingFiles.includes(file);
                  const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);

                  return (
                    <Box
                      key={fileId}
                      sx={{
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                        p: 1.5,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1,
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 500,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {file.name}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {fileSizeMB} MB
                          </Typography>
                        </Box>
                        {!isUploading && (
                          <IconButton
                            size="small"
                            onClick={() => handleRemoveFile(index)}
                            disabled={uploading}
                            sx={{ ml: 1 }}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        )}
                        {isUploading && progress !== undefined && (
                          <Box sx={{ ml: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                            {progress === -1 ? (
                              <Typography variant="caption" sx={{ color: 'error.main' }}>
                                Failed
                              </Typography>
                            ) : progress === 100 ? (
                              <Typography variant="caption" sx={{ color: 'success.main' }}>
                                Done
                              </Typography>
                            ) : (
                              <CircularProgress size={20} />
                            )}
                          </Box>
                        )}
                      </Box>
                      {isUploading && progress !== undefined && progress >= 0 && progress < 100 && (
                        <LinearProgress variant="determinate" value={progress} />
                      )}
                    </Box>
                  );
                })}
              </Box>
            </Box>
          )}

          {/* Upload Documents button */}
          <MuiButton
            variant="contained"
            onClick={handleUploadDocuments}
            disabled={!selectedVendorId || uploadedFiles.length === 0 || uploading || !vendorTags || !vendorTags.trim()}
            sx={{
              bgcolor: 'primary.main',
              color: 'white',
              textTransform: 'none',
              fontWeight: 600,
              px: 3,
              py: 1.5,
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
              '&:hover': {
                bgcolor: 'primary.dark',
                boxShadow: '0 4px 8px rgba(0, 0, 0, 0.15)',
              },
              '&:disabled': {
                bgcolor: 'action.disabledBackground',
                color: 'action.disabled',
                boxShadow: 'none',
              },
            }}
          >
            {uploading ? 'Uploading...' : 'Upload Documents'}
          </MuiButton>
        </Box>
      </Box>

      {/* Vendor Proposals List - Only show after first successful upload */}
      {hasFetchedProposals && (
        <Box sx={{ mt: 4 }}>
          <Typography 
            variant="h6" 
            sx={{ 
              mb: 3, 
              fontWeight: 600,
              color: 'text.primary',
            }}
          >
            Uploaded Proposals
          </Typography>
          {proposalsLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={24} />
            </Box>
          ) : vendorProposals.length === 0 ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <Typography variant="body2" color="text.secondary">
                No proposals uploaded yet
              </Typography>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column' }}>
              {(() => {
                // Group proposals by vendor name
                const groupedProposals = vendorProposals.reduce((acc, proposal) => {
                  const vendorName = proposal.vendor_name || 'N/A';
                  if (!acc[vendorName]) {
                    acc[vendorName] = [];
                  }
                  acc[vendorName].push(proposal);
                  return acc;
                }, {} as Record<string, typeof vendorProposals>);

                const vendorEntries = Object.entries(groupedProposals);
                const vendorCount = vendorEntries.length;

                return (
                  <Paper
                    elevation={0}
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 2,
                      mb: 2,
                      bgcolor: 'background.paper',
                      overflow: 'hidden',
                      boxShadow: '0 1px 3px rgba(0, 0, 0, 0.12)',
                    }}
                  >
                    {/* Header with counts */}
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: { xs: 2, md: 4 },
                        py: 2,
                        px: 3,
                      }}
                    >
                      {/* Left: Vendors title */}
                      <Typography 
                        variant="subtitle2" 
                        sx={{ 
                          fontWeight: 600, 
                          fontSize: '0.875rem',
                          minWidth: { xs: 'auto', md: 200 },
                          flexShrink: 0,
                        }}
                      >
                        Vendors ({vendorCount})
                      </Typography>

                      {/* Center: Tags title */}
                      <Box
                        sx={{
                          flex: { xs: '1 1 100%', md: '1 1 auto' },
                          minWidth: { xs: 'auto', md: 200 },
                          maxWidth: { xs: '100%', md: 200 },
                          px: { xs: 0, md: 2 },
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: { xs: 'flex-start', md: 'center' },
                        }}
                      >
                        <Typography 
                          variant="subtitle2" 
                          sx={{ 
                            fontWeight: 600, 
                            fontSize: '0.875rem',
                          }}
                        >
                          Tags
                        </Typography>
                      </Box>

                      {/* Right: Documents title - aligned with documents column */}
                      <Box
                        sx={{
                          flex: { xs: '1 1 100%', md: '0 0 auto' },
                          minWidth: { xs: '100%', md: 320 },
                          maxWidth: { xs: '100%', md: 400 },
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: { xs: 'flex-start', md: 'flex-start' },
                        }}
                      >
                        <Typography 
                          variant="subtitle2" 
                          sx={{ 
                            fontWeight: 600, 
                            fontSize: '0.875rem',
                          }}
                        >
                          Documents
                        </Typography>
                      </Box>
                    </Box>

                    {/* Horizontal divider */}
                    <Divider sx={{ borderColor: 'grey.300' }} />

                    {/* Vendor rows - Each document with its own tags */}
                    <Box>
                      {vendorEntries.map(([vendorName, proposals], vendorIndex) => {
                      // Get eligibility status for this vendor
                      const eligibilityResult = eligibilityResultsByVendor[vendorName];
                      const eligibilityStatus = eligibilityResult?.status || 'pending';
                      const failureReasonsRaw = eligibilityResult?.failure_reasons;

                      console.log(`Rendering vendor: ${vendorName}, status: ${eligibilityStatus}, has result:`, !!eligibilityResult);

                      // Format failure reasons for display
                      // failure_reasons can be: null, string, or array of objects with { criterion_text, is_mandatory, ai_reasoning }
                      const hasFailureReasons = failureReasonsRaw !== null && failureReasonsRaw !== undefined &&
                        (Array.isArray(failureReasonsRaw) ? failureReasonsRaw.length > 0 : String(failureReasonsRaw).trim() !== '');

                      // Render each proposal (document) as a separate row with its own tags
                      return proposals.map((proposal, proposalIndex) => {
                        // Get tags for this specific proposal
                        const proposalTags = Array.isArray(proposal.tags)
                          ? proposal.tags.map((tag: any) => typeof tag === 'string' ? tag : tag?.name || '').filter(Boolean)
                          : [];

                        // Show vendor name and eligibility status only for the first proposal of each vendor
                        const isFirstProposal = proposalIndex === 0;
                        const isLastProposal = proposalIndex === proposals.length - 1;
                        const isLastVendor = vendorIndex === vendorEntries.length - 1;

                        return (
                          <Box
                            key={`${vendorName}-${proposal.id}`}
                            sx={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: { xs: 2, md: 4 },
                              py: 3,
                              px: 3,
                              borderBottom: (isLastProposal && !isLastVendor) || (!isLastProposal) ? '1px solid' : 'none',
                              borderColor: 'divider',
                              flexWrap: { xs: 'wrap', md: 'nowrap' },
                              transition: 'background-color 0.2s ease-in-out',
                              '&:hover': {
                                bgcolor: 'action.hover',
                              },
                            }}
                          >
                            {/* Left: Vendor Name with Eligibility Status - Only show for first proposal */}
                            <Box sx={{ minWidth: { xs: '100%', md: 200 }, flexShrink: 0, maxWidth: { xs: '100%', md: 200 }, display: 'flex', flexDirection: 'column', gap: 1 }}>
                              {isFirstProposal ? (
                                <>
                                  <MuiTextField
                                    value={vendorName}
                                    variant="outlined"
                                    size="small"
                                    fullWidth
                                    disabled
                                    sx={{
                                      '& .MuiInputBase-root': {
                                        bgcolor: 'grey.50',
                                        '&.Mui-disabled': {
                                          bgcolor: 'grey.50',
                                        },
                                      },
                                      '& .MuiOutlinedInput-notchedOutline': {
                                        borderColor: 'grey.300',
                                      },
                                    }}
                                  />
                                  {/* Eligibility Status Chip */}
                                  {eligibilityStatus !== 'pending' && (
                                    eligibilityStatus === 'failed' ? (
                                      hasFailureReasons ? (
                                        <Tooltip
                                          title={
                                            <Box
                                              component="div"
                                              sx={{
                                                width: '100%',
                                                maxWidth: '650px',
                                                minWidth: '320px',
                                              }}
                                            >
                                              {/* Header Section */}
                                              <Box sx={{ mb: 2.5, pb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
                                                <Typography
                                                  variant="subtitle2"
                                                  sx={{
                                                    fontSize: '0.9375rem',
                                                    fontWeight: 700,
                                                    color: 'text.primary',
                                                    mb: 1.5,
                                                    letterSpacing: '0.01em',
                                                  }}
                                                >
                                                  Reason:
                                                </Typography>
                                                
                                                {/* Failed Chip */}
                                                <Box>
                                                  <StatusChip status="failed" />
                                                </Box>
                                              </Box>
                                              
                                              {/* Failure Reasons Content */}
                                              <Box
                                                sx={{
                                                  maxHeight: '450px',
                                                  overflowY: 'auto',
                                                  pr: 1,
                                                  '&::-webkit-scrollbar': {
                                                    width: '8px',
                                                  },
                                                  '&::-webkit-scrollbar-track': {
                                                    background: '#f5f5f5',
                                                    borderRadius: '4px',
                                                  },
                                                  '&::-webkit-scrollbar-thumb': {
                                                    background: '#bdbdbd',
                                                    borderRadius: '4px',
                                                    '&:hover': {
                                                      background: '#9e9e9e',
                                                    },
                                                  },
                                                }}
                                              >
                                                {(() => {
                                                  // Parse and render structured failure reasons
                                                  const renderFailureReasons = () => {
                                                    if (!failureReasonsRaw) return null;
                                                    
                                                    // If it's a string
                                                    if (typeof failureReasonsRaw === 'string') {
                                                      return (
                                                        <Typography
                                                          variant="body2"
                                                          sx={{
                                                            fontSize: '0.875rem',
                                                            lineHeight: 1.75,
                                                            color: 'text.primary',
                                                            wordBreak: 'break-word',
                                                          }}
                                                        >
                                                          {failureReasonsRaw.trim()}
                                                        </Typography>
                                                      );
                                                    }
                                                    
                                                    // If it's an array
                                                    if (Array.isArray(failureReasonsRaw)) {
                                                      const reasonsArray = failureReasonsRaw as any[];
                                                      const validReasons = reasonsArray.filter((r: any) => r !== null && r !== undefined);
                                                      
                                                      return (
                                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                                                          {validReasons.map((reason: any, index: number) => {
                                                            // If it's an object with structured data
                                                            if (typeof reason === 'object' && reason !== null) {
                                                              const criterionText = reason.criterion_text || reason.criterion || reason.text || '';
                                                              const aiReasoning = reason.ai_reasoning || reason.reasoning || reason.reason || '';
                                                              const isMandatory = reason.is_mandatory !== undefined ? reason.is_mandatory : null;
                                                              
                                                              return (
                                                                <Box
                                                                  key={index}
                                                                  sx={{
                                                                    display: 'flex',
                                                                    flexDirection: 'column',
                                                                    gap: 1.25,
                                                                  }}
                                                                >
                                                                  {/* Numbered Point */}
                                                                  <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
                                                                    <Typography
                                                                      variant="body2"
                                                                      sx={{
                                                                        fontSize: '0.875rem',
                                                                        fontWeight: 700,
                                                                        color: 'text.primary',
                                                                        minWidth: '24px',
                                                                        lineHeight: 1.75,
                                                                      }}
                                                                    >
                                                                      {index + 1}.
                                                                    </Typography>
                                                                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
                                                                      {/* Requirement Text */}
                                                                      {criterionText && (
                                                                        <Box>
                                                                          <Typography
                                                                            variant="body2"
                                                                            component="span"
                                                                            sx={{
                                                                              fontSize: '0.875rem',
                                                                              fontWeight: 600,
                                                                              color: 'text.primary',
                                                                              lineHeight: 1.75,
                                                                              display: 'block',
                                                                              mb: 0.5,
                                                                            }}
                                                                          >
                                                                            Requirement:
                                                                          </Typography>
                                                                          <Typography
                                                                            variant="body2"
                                                                            sx={{
                                                                              fontSize: '0.875rem',
                                                                              lineHeight: 1.75,
                                                                              color: 'text.primary',
                                                                              wordBreak: 'break-word',
                                                                              pl: 1,
                                                                              borderLeft: '2px solid',
                                                                              borderColor: 'primary.light',
                                                                            }}
                                                                          >
                                                                            {criterionText}
                                                                            {isMandatory !== null && (
                                                                              <Chip
                                                                                label={isMandatory ? 'Mandatory' : 'Optional'}
                                                                                size="small"
                                                                                sx={{
                                                                                  ml: 1,
                                                                                  height: '20px',
                                                                                  fontSize: '0.6875rem',
                                                                                  fontWeight: 600,
                                                                                  bgcolor: isMandatory ? 'error.lighter' : 'warning.lighter',
                                                                                  color: isMandatory ? 'error.main' : 'warning.main',
                                                                                }}
                                                                              />
                                                                            )}
                                                                          </Typography>
                                                                        </Box>
                                                                      )}
                                                                      
                                                                      {/* Reason for Failure */}
                                                                      {aiReasoning && (
                                                                        <Box>
                                                                          <Typography
                                                                            variant="body2"
                                                                            component="span"
                                                                            sx={{
                                                                              fontSize: '0.875rem',
                                                                              fontWeight: 600,
                                                                              color: 'error.main',
                                                                              lineHeight: 1.75,
                                                                              display: 'block',
                                                                              mb: 0.5,
                                                                            }}
                                                                          >
                                                                            Reason for Failure:
                                                                          </Typography>
                                                                          <Typography
                                                                            variant="body2"
                                                                            sx={{
                                                                              fontSize: '0.875rem',
                                                                              lineHeight: 1.75,
                                                                              color: 'text.secondary',
                                                                              wordBreak: 'break-word',
                                                                              pl: 1,
                                                                              borderLeft: '2px solid',
                                                                              borderColor: 'error.light',
                                                                            }}
                                                                          >
                                                                            {aiReasoning}
                                                                          </Typography>
                                                                        </Box>
                                                                      )}
                                                                    </Box>
                                                                  </Box>
                                                                </Box>
                                                              );
                                                            }
                                                            
                                                            // If it's a string in the array
                                                            if (typeof reason === 'string') {
                                                              return (
                                                                <Box
                                                                  key={index}
                                                                  sx={{
                                                                    display: 'flex',
                                                                    gap: 1.5,
                                                                    alignItems: 'flex-start',
                                                                  }}
                                                                >
                                                                  <Typography
                                                                    variant="body2"
                                                                    sx={{
                                                                      fontSize: '0.875rem',
                                                                      fontWeight: 700,
                                                                      color: 'text.primary',
                                                                      minWidth: '24px',
                                                                      lineHeight: 1.75,
                                                                    }}
                                                                  >
                                                                    {index + 1}.
                                                                  </Typography>
                                                                  <Typography
                                                                    variant="body2"
                                                                    sx={{
                                                                      fontSize: '0.875rem',
                                                                      lineHeight: 1.75,
                                                                      color: 'text.primary',
                                                                      wordBreak: 'break-word',
                                                                      flex: 1,
                                                                    }}
                                                                  >
                                                                    {reason.trim()}
                                                                  </Typography>
                                                                </Box>
                                                              );
                                                            }
                                                            
                                                            return null;
                                                          })}
                                                        </Box>
                                                      );
                                                    }
                                                    
                                                    // Fallback
                                                    return (
                                                      <Typography
                                                        variant="body2"
                                                        sx={{
                                                          fontSize: '0.875rem',
                                                          lineHeight: 1.75,
                                                          color: 'text.primary',
                                                          wordBreak: 'break-word',
                                                        }}
                                                      >
                                                        {String(failureReasonsRaw).trim()}
                                                      </Typography>
                                                    );
                                                  };
                                                  
                                                  return renderFailureReasons();
                                                })()}
                                              </Box>
                                            </Box>
                                          }
                                          arrow
                                          placement="top"
                                          componentsProps={{
                                            tooltip: {
                                              sx: {
                                                bgcolor: '#ffffff',
                                                maxWidth: '700px',
                                                minWidth: '320px',
                                                padding: '24px 28px',
                                                boxShadow: '0px 8px 32px rgba(0, 0, 0, 0.12), 0px 2px 8px rgba(0, 0, 0, 0.08)',
                                                borderRadius: '12px',
                                                border: '1px solid rgba(0, 0, 0, 0.08)',
                                              },
                                            },
                                            arrow: {
                                              sx: {
                                                color: '#ffffff',
                                                '&::before': {
                                                  border: '1px solid rgba(0, 0, 0, 0.08)',
                                                },
                                              },
                                            },
                                          }}
                                        >
                                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, cursor: 'help' }}>
                                            <StatusChip status="failed" />
                                            <InfoIcon sx={{ fontSize: '18px', color: 'error.main' }} />
                                          </Box>
                                        </Tooltip>
                                      ) : (
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                          <StatusChip status="failed" />
                                        </Box>
                                      )
                                    ) : (
                                      <StatusChip status="passed" />
                                    )
                                  )}
                                </>
                              ) : (
                                <Box sx={{ minHeight: '40px' }} /> // Spacer to align with first row
                              )}
                            </Box>

                            {/* Center: Tags for this specific proposal */}
                            <Box
                              sx={{
                                display: 'flex',
                                gap: 1,
                                flexWrap: 'wrap',
                                alignItems: { xs: 'center', md: 'flex-start' },
                                flex: { xs: '1 1 100%', md: '1 1 auto' },
                                minWidth: { xs: 'auto', md: 200 },
                                maxWidth: { xs: '100%', md: 200 },
                                px: { xs: 0, md: 2 },
                                justifyContent: { xs: 'flex-start', md: 'center' },
                              }}
                            >
                              {proposalTags.length > 0 ? (
                                proposalTags.map((tagName, tagIndex) => (
                                  <Chip
                                    key={tagIndex}
                                    label={tagName}
                                    size="small"
                                    sx={{
                                      bgcolor: 'primary.lighter',
                                      color: 'primary.main',
                                      borderRadius: '16px',
                                      height: '28px',
                                      fontSize: '0.75rem',
                                      fontWeight: 500,
                                      '& .MuiChip-label': {
                                        px: 1.5,
                                      },
                                    }}
                                  />
                                ))
                              ) : (
                                <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
                                  No tags
                                </Typography>
                              )}
                            </Box>

                            {/* Right: Document with Actions */}
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                                flex: { xs: '1 1 100%', md: '0 0 auto' },
                                minWidth: { xs: '100%', md: 320 },
                                maxWidth: { xs: '100%', md: 400 },
                                justifyContent: { xs: 'space-between', md: 'flex-end' },
                              }}
                            >
                              <Typography
                                variant="body2"
                                sx={{
                                  fontWeight: 600,
                                  color: 'text.primary',
                                  mr: 'auto',
                                  flex: { xs: 1, md: 'none' },
                                }}
                              >
                                {proposal.original_filename || 'N/A'}
                              </Typography>
                              <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', flexShrink: 0 }}>
                                {viewingProposalId === proposal.id || downloadingProposalId === proposal.id ? (
                                  <>
                                    <CircularProgress size={16} sx={{ color: 'primary.main' }} />
                                    <Typography variant="caption" sx={{ color: 'text.secondary', ml: 0.5, minWidth: '60px' }}>
                                      {downloadingProposalId === proposal.id ? 'Downloading...' : 'Opening...'}
                                    </Typography>
                                  </>
                                ) : (
                                  <IconButton
                                    size="small"
                                    onClick={() => handleViewProposal(proposal)}
                                    disabled={viewingProposalId === proposal.id || downloadingProposalId === proposal.id}
                                    sx={{ color: 'primary.main' }}
                                    title="View document"
                                  >
                                    <VisibilityIcon fontSize="small" />
                                  </IconButton>
                                )}
                                <IconButton
                                  size="small"
                                  onClick={() => handleDeleteProposal(proposal)}
                                  disabled={viewingProposalId === proposal.id || downloadingProposalId === proposal.id || isDeleting}
                                  sx={{ color: 'error.main' }}
                                  title="Delete proposal"
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </Box>
                            </Box>
                          </Box>
                        );
                      });
                      })}
                      </Box>
                    </Paper>
                  );
              })()}
            </Box>
          )}
        </Box>
      )}

      {/* Upload Progress Dialog */}
      <MuiDialog
        open={uploading && currentUploadingFile !== null}
        onClose={() => {}} // Prevent closing during upload
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            p: 3,
          },
        }}
      >
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* Header with spinner and text */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <CircularProgress size={24} sx={{ color: 'primary.main' }} />
              <Typography variant="body1" sx={{ fontWeight: 500, color: 'text.primary' }}>
                Uploading document...
              </Typography>
            </Box>

            {/* Progress bar */}
            <LinearProgress 
              variant="determinate" 
              value={currentFileProgress >= 0 ? currentFileProgress : 0}
              sx={{
                height: 8,
                borderRadius: 4,
                backgroundColor: 'grey.200',
                '& .MuiLinearProgress-bar': {
                  borderRadius: 4,
                },
              }}
            />

            {/* File name */}
            {currentUploadingFile && (
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
                Files: {currentUploadingFile.name}
              </Typography>
            )}
          </Box>
        </DialogContent>
      </MuiDialog>

      {/* Processing Progress Dialog - For Extract Criteria and Eligibility Test */}
      <MuiDialog
        open={runningEligibilityTest && processingMessage !== ''}
        onClose={() => {}} // Prevent closing during processing
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            p: 3,
          },
        }}
      >
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* Header with spinner and text */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <CircularProgress size={24} sx={{ color: 'primary.main' }} />
              <Typography variant="body1" sx={{ fontWeight: 500, color: 'text.primary' }}>
                {processingMessage}
              </Typography>
            </Box>

            {/* Progress bar - indeterminate for processing */}
            <LinearProgress 
              sx={{
                height: 8,
                borderRadius: 4,
                backgroundColor: 'grey.200',
                '& .MuiLinearProgress-bar': {
                  borderRadius: 4,
                },
              }}
            />
          </Box>
        </DialogContent>
      </MuiDialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteConfirmationOpen}
        onClose={handleCancelDelete}
        onConfirm={handleConfirmDelete}
        title="Delete Proposal"
        confirmText="Delete"
        cancelText="Cancel"
        loading={isDeleting}
        maxWidth="sm"
      >
        <Box sx={{ py: 2 }}>
          <Typography variant="body1" paragraph>
            Are you sure you want to delete this proposal? This action cannot be undone.
          </Typography>
          {proposalToDelete && (
            <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
              Proposal: <strong>{proposalToDelete.original_filename}</strong>
            </Typography>
          )}
        </Box>
      </Dialog>

    </Box>
  );
};

export default UploadVendorProposalStep;

