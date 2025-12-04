/**
 * CriteriaModal Component
 * Modal for viewing/editing eligibility or evaluation criteria
 */
import React from 'react';
import { 
  Box, 
  Typography, 
  Grid, 
  Dialog as MuiDialog,
  DialogTitle,
  DialogContent,
  IconButton,
} from '@mui/material';
import { TextField, Button } from '@components/wrappers';
import { Criteria } from '../../types/project.types';
import { Close as CloseIcon } from '@mui/icons-material';

/**
 * Props for CriteriaModal component
 */
interface CriteriaModalProps {
  /**
   * Whether the modal is open
   */
  open: boolean;
  /**
   * Handler for closing the modal
   */
  onClose: () => void;
  /**
   * Modal title
   */
  title: string;
  /**
   * Criteria data
   */
  criteria: Criteria[];
  /**
   * Handler for saving criteria
   */
  onSave?: (criteria: Criteria[]) => void;
  /**
   * Whether the modal is in edit mode
   */
  editable?: boolean;
}

/**
 * CriteriaModal Component
 * @param props - Component props
 * @returns JSX Element
 */
export const CriteriaModal: React.FC<CriteriaModalProps> = ({
  open,
  onClose,
  title,
  criteria,
  onSave,
  editable = false,
}) => {
  const [localCriteria, setLocalCriteria] = React.useState<Criteria[]>(criteria);

  React.useEffect(() => {
    setLocalCriteria(criteria);
  }, [criteria]);

  // Check if this is Evaluation Criteria modal (not Eligibility Criteria)
  const isEvaluationCriteria = title.toLowerCase().includes('evaluation');

  /**
   * Removes keywords like "Evidence Required:", "Mandatory:", "Scoring Formulas:", "Additional Rules:", and "Max Points:" from text
   */
  const removeKeywords = (text: string): string => {
    if (!text) return '';
    
    let cleanedText = text;
    
    // Remove "Evidence Required:" and everything after it
    const evidenceIndex = cleanedText.indexOf('Evidence Required:');
    if (evidenceIndex !== -1) {
      cleanedText = cleanedText.substring(0, evidenceIndex);
    }
    
    // Remove "Mandatory:" and everything after it
    const mandatoryIndex = cleanedText.indexOf('Mandatory:');
    if (mandatoryIndex !== -1) {
      cleanedText = cleanedText.substring(0, mandatoryIndex);
    }
    
    // Remove "Scoring Formulas:" and everything after it
    const scoringFormulasIndex = cleanedText.indexOf('Scoring Formulas:');
    if (scoringFormulasIndex !== -1) {
      cleanedText = cleanedText.substring(0, scoringFormulasIndex);
    }
    
    // Remove "Additional Rules:" and everything after it
    const additionalRulesIndex = cleanedText.indexOf('Additional Rules:');
    if (additionalRulesIndex !== -1) {
      cleanedText = cleanedText.substring(0, additionalRulesIndex);
    }
    
    // Remove "Max Points:" and everything after it (case insensitive)
    const maxPointsIndex = cleanedText.search(/Max Points:/i);
    if (maxPointsIndex !== -1) {
      cleanedText = cleanedText.substring(0, maxPointsIndex);
    }
    
    // Clean up trailing whitespace
    return cleanedText.trim();
  };

  /**
   * Handles save
   */
  const handleSave = () => {
    if (onSave) {
      onSave(localCriteria);
    }
    onClose();
  };

  return (
    <MuiDialog 
      open={open} 
      onClose={onClose} 
      maxWidth="md" 
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: '12px',
          boxShadow: '0px 8px 32px rgba(0, 0, 0, 0.12)',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          p: 3,
          pb: 2.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography 
          variant="h6" 
          sx={{ 
            fontWeight: 600,
            fontSize: '1.25rem',
            color: 'text.primary',
          }}
        >
          {title}
        </Typography>
        <IconButton
          onClick={onClose}
          size="small"
          sx={{
            color: 'text.secondary',
            borderRadius: '8px',
            transition: 'all 0.2s ease-in-out',
            '&:hover': {
              bgcolor: 'action.hover',
              color: 'text.primary',
            },
          }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      
      <DialogContent 
        sx={{ 
          p: 3,
          pt: 2,
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          // Custom scrollbar styling
          '&::-webkit-scrollbar': {
            width: '10px',
          },
          '&::-webkit-scrollbar-track': {
            background: '#f5f5f5',
            borderRadius: '4px',
          },
          '&::-webkit-scrollbar-thumb': {
            background: '#c1c1c1',
            borderRadius: '4px',
            '&:hover': {
              background: '#a8a8a8',
            },
          },
          // Firefox scrollbar
          scrollbarWidth: 'thin',
          scrollbarColor: '#c1c1c1 #f5f5f5',
        }}
      >
        {/* Header Row - Column Titles */}
        <Grid 
          container 
          spacing={3}
          sx={{ 
            mb: 3,
            pb: 2.5,
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Grid item xs={12} sm={isEvaluationCriteria ? 4 : 5} md={isEvaluationCriteria ? 3 : 3}>
            <Typography 
              variant="subtitle2" 
              sx={{ 
                fontWeight: 600, 
                fontSize: '0.75rem',
                color: 'text.secondary',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                textAlign: { xs: 'left', md: 'left' },
              }}
            >
              Criteria
            </Typography>
          </Grid>
          {isEvaluationCriteria && (
            <Grid item xs={12} sm={2} md={2}>
              <Typography 
                variant="subtitle2" 
                sx={{ 
                  fontWeight: 600, 
                  fontSize: '0.75rem',
                  color: 'text.secondary',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  textAlign: { xs: 'left', sm: 'center', md: 'center' },
                }}
              >
                Score
              </Typography>
            </Grid>
          )}
          <Grid item xs={12} sm={isEvaluationCriteria ? 6 : 7} md={isEvaluationCriteria ? 7 : 9}>
            <Typography 
              variant="subtitle2" 
              sx={{ 
                fontWeight: 600, 
                fontSize: '0.75rem',
                color: 'text.secondary',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                textAlign: { xs: 'left', md: 'left' },
              }}
            >
              Values
            </Typography>
          </Grid>
        </Grid>

        {/* Criteria Rows - Each row contains criteria name and value textbox */}
        <Box 
          sx={{ 
            display: 'flex', 
            flexDirection: 'column', 
            gap: 3,
            width: '100%',
            // Custom scrollbar styling for nested scrollable content
            '& *::-webkit-scrollbar': {
              width: '8px',
              height: '8px',
            },
            '& *::-webkit-scrollbar-track': {
              background: '#f5f5f5',
              borderRadius: '4px',
            },
            '& *::-webkit-scrollbar-thumb': {
              background: '#c1c1c1',
              borderRadius: '4px',
              '&:hover': {
                background: '#a8a8a8',
              },
            },
          }}
        >
          {localCriteria.map((criterion, index) => (
            <Grid 
              container 
              spacing={3}
              key={index}
              sx={{
                width: '100%',
                alignItems: 'flex-start',
                '&:last-child': {
                  mb: 0,
                },
              }}
            >
              {/* Criteria Name Column - Fixed width on desktop */}
              <Grid 
                item 
                xs={12} 
                sm={isEvaluationCriteria ? 4 : 5} 
                md={isEvaluationCriteria ? 3 : 3}
                sx={{
                  minWidth: { md: '180px' },
                  maxWidth: { md: isEvaluationCriteria ? '200px' : '220px' },
                }}
              >
                <Box 
                  sx={{ 
                    display: 'flex', 
                    alignItems: 'flex-start',
                    height: '100%',
                    pt: { xs: 0, md: 1 },
                  }}
                >
                  <Typography 
                    variant="subtitle2" 
                    sx={{ 
                      fontWeight: 600, 
                      fontSize: '0.875rem',
                      color: 'text.primary',
                      lineHeight: 1.6,
                      wordBreak: 'break-word',
                      whiteSpace: 'normal',
                      width: '100%',
                    }}
                  >
                    {criterion.name}
                  </Typography>
                </Box>
              </Grid>

              {/* Score Column - Shows max_points (only for Evaluation Criteria) */}
              {isEvaluationCriteria && (
                <Grid 
                  item 
                  xs={12} 
                  sm={2} 
                  md={2}
                  sx={{
                    display: { xs: 'flex', sm: 'flex' },
                    justifyContent: { xs: 'flex-start', sm: 'center', md: 'center' },
                  }}
                >
                  <Box 
                    sx={{ 
                      display: 'flex', 
                      alignItems: 'flex-start',
                      height: '100%',
                      pt: { xs: 0, md: 1 },
                      width: '100%',
                      justifyContent: { xs: 'flex-start', sm: 'center', md: 'center' },
                    }}
                  >
                    <Typography 
                      variant="body2" 
                      sx={{ 
                        fontWeight: 600, 
                        fontSize: '0.875rem',
                        color: 'text.primary',
                        lineHeight: 1.6,
                      }}
                    >
                      {criterion.max_points !== undefined && criterion.max_points !== null 
                        ? criterion.max_points 
                        : '-'}
                    </Typography>
                  </Box>
                </Grid>
              )}

              {/* Value Textbox Column - Full fluid width */}
              <Grid 
                item 
                xs={12} 
                sm={isEvaluationCriteria ? 6 : 7} 
                md={isEvaluationCriteria ? 7 : 9}
                sx={{
                  flex: 1,
                  minWidth: 0, // Allows flex item to shrink below content size
                }}
              >
                <TextField
                  value={removeKeywords(criterion.description || '')}
                  multiline
                  rows={criterion.description && criterion.description.length > 50 ? 4 : 3}
                  fullWidth
                  variant="outlined"
                  disabled={!editable}
                  onChange={(e) => {
                    if (editable) {
                      const updatedCriteria = [...localCriteria];
                      updatedCriteria[index] = {
                        ...updatedCriteria[index],
                        description: e.target.value,
                      };
                      setLocalCriteria(updatedCriteria);
                    }
                  }}
                  sx={{
                    width: '100%',
                    '& .MuiOutlinedInput-root': {
                      fontSize: '0.875rem',
                      backgroundColor: editable ? 'background.paper' : 'grey.50',
                      borderRadius: '8px',
                      width: '100%',
                      boxShadow: editable ? 'none' : '0px 1px 2px rgba(0, 0, 0, 0.05)',
                      transition: 'all 0.2s ease-in-out',
                      '& fieldset': {
                        borderColor: editable ? 'grey.300' : 'grey.300',
                        borderWidth: '1px',
                      },
                      '&.Mui-disabled': {
                        backgroundColor: 'grey.50',
                        cursor: 'default',
                        '& fieldset': {
                          borderColor: 'grey.300',
                        },
                        '& .MuiInputBase-input': {
                          color: 'text.secondary',
                          WebkitTextFillColor: 'unset',
                          cursor: 'default',
                        },
                      },
                      '&:hover': editable ? {
                        '& fieldset': {
                          borderColor: 'primary.main',
                        },
                        boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.08)',
                      } : {
                        '& fieldset': {
                          borderColor: 'grey.400',
                        },
                      },
                      '&.Mui-focused': editable ? {
                        '& fieldset': {
                          borderColor: 'primary.main',
                          borderWidth: '2px',
                        },
                        boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.1)',
                      } : {},
                      '& .MuiInputBase-input': {
                        fontSize: '0.875rem',
                        color: editable ? 'text.primary' : 'text.secondary',
                        padding: '16px 20px',
                        lineHeight: 1.6,
                        width: '100%',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        overflowWrap: 'break-word',
                      },
                      '& .MuiInputBase-inputMultiline': {
                        width: '100%',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                        overflowWrap: 'break-word',
                        // Custom scrollbar for textarea
                        '&::-webkit-scrollbar': {
                          width: '8px',
                        },
                        '&::-webkit-scrollbar-track': {
                          background: '#f5f5f5',
                          borderRadius: '4px',
                        },
                        '&::-webkit-scrollbar-thumb': {
                          background: '#c1c1c1',
                          borderRadius: '4px',
                          '&:hover': {
                            background: '#a8a8a8',
                          },
                        },
                      },
                    },
                  }}
                />
              </Grid>
            </Grid>
          ))}
        </Box>

        {/* Save Button */}
        {editable && onSave && (
          <Box 
            sx={{ 
              display: 'flex', 
              justifyContent: 'flex-end', 
              mt: 4, 
              pt: 3, 
              borderTop: '1px solid', 
              borderColor: 'divider',
            }}
          >
            <Button
              variant="contained"
              onClick={handleSave}
              sx={{
                bgcolor: '#284375',
                color: 'white',
                minWidth: 120,
                height: 42,
                textTransform: 'none',
                fontSize: '0.875rem',
                fontWeight: 600,
                borderRadius: '8px',
                boxShadow: '0px 2px 4px rgba(40, 67, 117, 0.2)',
                transition: 'all 0.2s ease-in-out',
                '&:hover': {
                  boxShadow: '0px 4px 8px rgba(40, 67, 117, 0.3)',
                  bgcolor: '#1e3358',
                  transform: 'translateY(-1px)',
                },
                '&:active': {
                  transform: 'translateY(0px)',
                },
              }}
            >
              Save
            </Button>
          </Box>
        )}
      </DialogContent>
    </MuiDialog>
  );
};

export default CriteriaModal;

