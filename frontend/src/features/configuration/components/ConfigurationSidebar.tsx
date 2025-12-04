/**
 * Configuration Sidebar Component
 * Left sidebar navigation for configuration options
 */
import React, { useState } from 'react';
import { Box, Paper, IconButton, Tooltip } from '@mui/material';
import {
    Category as CategoryIcon,
    Assessment as CriteriaIcon,
    LocalOffer as TagIcon,
    ChevronLeft as ChevronLeftIcon,
    ChevronRight as ChevronRightIcon,
} from '@mui/icons-material';

/**
 * Configuration option type
 */
export type ConfigurationType = 'category' | 'evaluation-criteria' | 'tag';

/**
 * Configuration Sidebar Props
 */
export interface ConfigurationSidebarProps {
    /**
     * Currently selected configuration type
     */
    selectedType: ConfigurationType;
    /**
     * Callback when a configuration type is selected
     */
    onSelect: (type: ConfigurationType) => void;
}

/**
 * Configuration menu items
 */
const menuItems: Array<{
    id: ConfigurationType;
    label: string;
    icon: React.ReactNode;
}> = [
    {
        id: 'category',
        label: 'Category Management',
        icon: <CategoryIcon />,
    },
    {
        id: 'evaluation-criteria',
        label: 'Evaluation criteria',
        icon: <CriteriaIcon />,
    },
    {
        id: 'tag',
        label: 'Tag Management',
        icon: <TagIcon />,
    },
];

/**
 * Configuration Sidebar Component
 * @param props - Component props
 * @returns JSX Element
 */
export const ConfigurationSidebar: React.FC<ConfigurationSidebarProps> = ({
    selectedType,
    onSelect,
}) => {
    const [isCollapsed, setIsCollapsed] = useState(false);

    const toggleSidebar = () => {
        setIsCollapsed(!isCollapsed);
    };

    return (
        <Paper
            sx={{
                width: isCollapsed ? 60 : 280,
                height: '100%',
                borderRadius: 0,
                borderRight: '1px solid',
                borderColor: 'divider',
                transition: 'width 0.3s ease',
                position: 'relative',
            }}
        >
            {/* Collapse/Expand Button */}
            <Box
                sx={{
                    position: 'absolute',
                    top: 16,
                    right: isCollapsed ? 8 : 16,
                    zIndex: 1,
                }}
            >
                <Tooltip title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} placement="right">
                    <IconButton
                        onClick={toggleSidebar}
                        size="small"
                        sx={{
                            bgcolor: '#F3F4F6',
                            '&:hover': {
                                bgcolor: '#E5E7EB',
                            },
                        }}
                    >
                        {isCollapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
                    </IconButton>
                </Tooltip>
            </Box>

            <Box sx={{ p: isCollapsed ? 1 : 2, mt: 7, display: 'flex', flexDirection: 'column', gap: 2 }}>
                {menuItems.map((item) => (
                    <Tooltip key={item.id} title={isCollapsed ? item.label : ''} placement="right">
                        <Box
                            onClick={() => onSelect(item.id)}
                            sx={{
                                border: '2px solid',
                                borderColor: selectedType === item.id ? '#3B82F6' : '#E5E7EB',
                                borderRadius: '8px',
                                backgroundColor: selectedType === item.id ? '#EFF6FF' : 'transparent',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                display: 'flex',
                                alignItems: 'center',
                                py: 1.5,
                                px: isCollapsed ? 1 : 2,
                                justifyContent: isCollapsed ? 'center' : 'flex-start',
                                '&:hover': {
                                    borderColor: '#3B82F6',
                                    backgroundColor: selectedType === item.id ? '#EFF6FF' : '#F9FAFB',
                                },
                            }}
                        >
                            <Box sx={{
                                mr: isCollapsed ? 0 : 2,
                                display: 'flex',
                                alignItems: 'center',
                                color: selectedType === item.id ? '#3B82F6' : '#6B7280',
                            }}>
                                {item.icon}
                            </Box>
                            {!isCollapsed && (
                                <Box
                                    sx={{
                                        fontSize: '0.95rem',
                                        fontWeight: selectedType === item.id ? 600 : 500,
                                        color: selectedType === item.id ? '#3B82F6' : '#374151',
                                    }}
                                >
                                    {item.label}
                                </Box>
                            )}
                        </Box>
                    </Tooltip>
                ))}
            </Box>
        </Paper>
    );
};

