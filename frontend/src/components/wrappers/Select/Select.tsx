/**
 * Custom Select wrapper component
 * Wraps Material-UI Select with simplified options API
 */
import React from 'react';
import {
    Select as MuiSelect,
    FormControl,
    InputLabel,
    MenuItem,
    FormHelperText,
} from '@mui/material';
import { CustomSelectProps } from './Select.types';

/**
 * Enterprise select component with options array support
 * @param props - Select properties
 * @returns JSX Element
 */
export const Select: React.FC<CustomSelectProps> = ({
    options,
    label,
    helperText,
    error = false,
    variant = 'outlined',
    fullWidth = true,
    InputLabelProps,
    sx,
    ...rest
}) => {
    const labelId = `${rest.id || 'select'}-label`;

    return (
        <FormControl variant={variant} fullWidth={fullWidth} error={error} sx={sx}>
            {label && <InputLabel id={labelId} {...InputLabelProps}>{label}</InputLabel>}
            <MuiSelect
                labelId={labelId}
                label={label}
                {...rest}
                MenuProps={{
                    PaperProps: {
                        sx: {
                            bgcolor: 'white',
                            color: 'rgba(0, 0, 0, 0.87)',
                            borderRadius: '8px',
                            border: '1px solid #e5e7eb',
                            mt: 0.5,
                            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
                            '& .MuiMenuItem-root': {
                                color: 'rgba(0, 0, 0, 0.87)',
                                '&:hover': {
                                    bgcolor: '#f3f4f6',
                                },
                                '&.Mui-selected': {
                                    bgcolor: '#e0e7ff',
                                    '&:hover': {
                                        bgcolor: '#c7d2fe',
                                    },
                                },
                            },
                        },
                    },
                }}
            >
                {options.map((option) => (
                    <MenuItem key={option.value} value={option.value} disabled={option.disabled}>
                        {option.label}
                    </MenuItem>
                ))}
            </MuiSelect>
            {helperText && <FormHelperText>{helperText}</FormHelperText>}
        </FormControl>
    );
};

export default Select;
