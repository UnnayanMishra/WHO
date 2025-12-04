/**
 * Add Vendor Modal Component
 * Modal dialog for adding a new vendor
 */
import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { TextField, Button, IconButton } from '@components/wrappers';
import { vendorService, CreateVendorRequest } from '../../services/vendor.service';
import { useNotification } from '@hooks/useNotification';

/**
 * Props for AddVendorModal component
 */
export interface AddVendorModalProps {
  /**
   * Whether the modal is open
   */
  open: boolean;
  /**
   * Handler for closing the modal
   */
  onClose: () => void;
  /**
   * Handler for successful vendor creation
   * @param vendor - The created vendor
   */
  onSuccess: (vendor: any) => void;
  /**
   * Project ID (required for creating vendor)
   */
  projectId?: string;
}

/**
 * Add Vendor Modal Component
 * @param props - Component props
 * @returns JSX Element
 */
export const AddVendorModal: React.FC<AddVendorModalProps> = ({
  open,
  onClose,
  onSuccess,
  projectId,
}) => {
  const theme = useTheme();
  const { showSuccess, showError } = useNotification();
  const [formData, setFormData] = useState<CreateVendorRequest>({
    vendor_name: '',
    contact_email: '',
    contact_phone: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof CreateVendorRequest, string>>>({});
  const [loading, setLoading] = useState(false);

  /**
   * Resets form when modal opens/closes
   */
  useEffect(() => {
    if (open) {
      setFormData({
        vendor_name: '',
        contact_email: '',
        contact_phone: '',
      });
      setErrors({});
    }
  }, [open]);

  /**
   * Handles form field changes
   */
  const handleChange = (field: keyof CreateVendorRequest) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const value = e.target.value;
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  /**
   * Validates form data
   */
  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof CreateVendorRequest, string>> = {};

    if (!formData.vendor_name.trim()) {
      newErrors.vendor_name = 'Vendor name is required';
    }

    if (!formData.contact_email.trim()) {
      newErrors.contact_email = 'Contact email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.contact_email)) {
      newErrors.contact_email = 'Invalid email address';
    }

    if (!formData.contact_phone.trim()) {
      newErrors.contact_phone = 'Contact phone is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  /**
   * Handles form submission
   */
  const handleSubmit = async () => {
    if (!validate() || !projectId) {
      return;
    }

    setLoading(true);
    try {
      const newVendor = await vendorService.createVendor(projectId, formData);
      showSuccess('Vendor added successfully');
      onSuccess(newVendor);
      onClose();
    } catch (error: any) {
      const errorMessage = error?.response?.data?.message || error?.message || 'Failed to add vendor';
      showError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handles modal close
   */
  const handleClose = () => {
    if (!loading) {
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2,
          backgroundColor: theme.palette.background.paper,
        },
      }}
    >
      {/* Header with title and close button */}
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          pb: 2,
          fontWeight: 700,
          color: theme.palette.text.primary,
          fontSize: '1.5rem',
        }}
      >
        Add New Vendor
        <IconButton
          onClick={handleClose}
          size="small"
          tooltip="Close"
          sx={{
            color: 'text.secondary',
            '&:hover': {
              backgroundColor: 'action.hover',
            },
          }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ px: 3, py: 2 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Vendor Name */}
          <TextField
            label="Vendor Name"
            value={formData.vendor_name}
            onChange={handleChange('vendor_name')}
            error={!!errors.vendor_name}
            helperText={errors.vendor_name}
            placeholder="Enter vendor name"
            fullWidth
            required
            disabled={loading}
          />

          {/* Contact Email */}
          <TextField
            label="Contact Email"
            value={formData.contact_email}
            onChange={handleChange('contact_email')}
            error={!!errors.contact_email}
            helperText={errors.contact_email}
            placeholder="Enter contact email"
            type="email"
            fullWidth
            required
            disabled={loading}
          />

          {/* Contact Phone */}
          <TextField
            label="Contact Phone"
            value={formData.contact_phone}
            onChange={handleChange('contact_phone')}
            error={!!errors.contact_phone}
            helperText={errors.contact_phone}
            placeholder="Enter contact phone"
            fullWidth
            required
            disabled={loading}
          />
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button
          onClick={handleClose}
          variant="outlined"
          disabled={loading}
          sx={{ textTransform: 'none' }}
        >
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          loading={loading}
          disabled={!projectId}
          sx={{
            bgcolor: '#284375',
            color: 'white',
            '&:hover': {
              bgcolor: '#1e3358',
            },
            textTransform: 'none',
          }}
        >
          Add Vendor
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddVendorModal;

