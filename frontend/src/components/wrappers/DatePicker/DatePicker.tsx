/**
 * Custom DatePicker wrapper component
 * Material-UI date picker with mm/dd/yy format
 */
import React from 'react';
import { DatePicker as MuiDatePicker } from '@mui/x-date-pickers/DatePicker';
import { CustomDatePickerProps } from './DatePicker.types';

/**
 * Enterprise date picker component
 * Displays dates in mm/dd/yy format
 * @param props - DatePicker properties
 * @returns JSX Element
 */
export const DatePicker: React.FC<CustomDatePickerProps> = ({
    label,
    value,
    onChange,
    helperText,
    error = false,
    disabled = false,
    minDate,
    maxDate,
    fullWidth = true,
    textFieldProps,
}) => {
    const handleChange = (newValue: Date | null) => {
        onChange(newValue);
    };

    return (
        <MuiDatePicker
            label={label}
            value={value}
            onChange={handleChange}
            disabled={disabled}
            minDate={minDate}
            maxDate={maxDate}
            format="MM/dd/yy"
            slotProps={{
                textField: {
                    helperText,
                    error,
                    fullWidth,
                    ...textFieldProps,
                },
            }}
        />
    );
};

export default DatePicker;
