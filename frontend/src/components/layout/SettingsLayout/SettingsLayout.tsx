/**
 * Settings Layout Component
 * Provides a horizontal tab navigation for settings pages
 */
import React from 'react';
import { Box, Tabs, Tab, TextField, InputAdornment, Button } from '@mui/material';
import { useNavigate, useLocation } from 'react-router-dom';
import SearchIcon from '@mui/icons-material/Search';

interface SettingsLayoutProps {
    children: React.ReactNode;
    onSearchChange?: (value: string) => void;
    searchValue?: string;
    showCreateButton?: boolean;
    onCreateClick?: () => void;
    createButtonLabel?: string;
}

interface TabConfig {
    label: string;
    icon: string;
    path: string;
}

const tabs: TabConfig[] = [
    {
        label: 'Category Management',
        icon: '👑',
        path: '/configuration/category',
    },
    {
        label: 'Evaluation Criteria',
        icon: '📋',
        path: '/configuration/evaluation-criteria',
    },
    {
        label: 'Tag Management',
        icon: '🏷️',
        path: '/configuration/tag-management',
    },
];

export const SettingsLayout: React.FC<SettingsLayoutProps> = ({
    children,
    onSearchChange,
    searchValue = '',
    showCreateButton = false,
    onCreateClick,
    createButtonLabel = 'Create',
}) => {
    const navigate = useNavigate();
    const location = useLocation();

    const currentTabIndex = tabs.findIndex((tab) => location.pathname === tab.path);
    const activeTab = currentTabIndex >= 0 ? currentTabIndex : 0;

    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        navigate(tabs[newValue].path);
    };

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: '#F5F5F7', py: 3, px: 4 }}>
            {/* Top Navigation Bar */}
            <Box
                sx={{
                    bgcolor: 'white',
                    borderRadius: '12px',
                    px: 2.5,
                    py: 1.5,
                    mb: 3,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
                }}
            >
                {/* Tabs */}
                <Tabs
                    value={activeTab}
                    onChange={handleTabChange}
                    sx={{
                        minHeight: 'auto',
                        '& .MuiTabs-indicator': {
                            display: 'none',
                        },
                    }}
                >
                    {tabs.map((tab, index) => (
                        <Tab
                            key={tab.path}
                            label={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <span style={{ fontSize: '1.1rem' }}>{tab.icon}</span>
                                    <span>{tab.label}</span>
                                </Box>
                            }
                            sx={{
                                minHeight: 'auto',
                                textTransform: 'none',
                                fontSize: '0.9rem',
                                fontWeight: 500,
                                color: activeTab === index ? '#7C3AED' : '#6B7280',
                                bgcolor: activeTab === index ? '#F3E8FF' : 'transparent',
                                borderRadius: '8px',
                                mr: 1,
                                px: 2.5,
                                py: 1.2,
                                minWidth: 'auto',
                                '&:hover': {
                                    bgcolor: activeTab === index ? '#F3E8FF' : '#F9FAFB',
                                },
                            }}
                        />
                    ))}
                </Tabs>

                {/* Right Side: Search and Create Button */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    {onSearchChange && (
                        <TextField
                            placeholder="Search"
                            value={searchValue}
                            onChange={(e) => onSearchChange(e.target.value)}
                            size="small"
                            sx={{
                                width: 220,
                                '& .MuiInputBase-root': {
                                    bgcolor: '#F3F4F6',
                                    borderRadius: '8px',
                                    fontSize: '0.9rem',
                                    height: 38,
                                    '& fieldset': {
                                        border: 'none',
                                    },
                                    '&:hover': {
                                        bgcolor: '#E5E7EB',
                                    },
                                    '&.Mui-focused': {
                                        bgcolor: '#E5E7EB',
                                    },
                                },
                                '& .MuiInputBase-input': {
                                    color: '#6B7280',
                                    '&::placeholder': {
                                        color: '#9CA3AF',
                                        opacity: 1,
                                    },
                                },
                            }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon sx={{ fontSize: '1.1rem', color: '#9CA3AF' }} />
                                    </InputAdornment>
                                ),
                            }}
                        />
                    )}

                    {showCreateButton && onCreateClick && (
                        <Button
                            variant="contained"
                            onClick={onCreateClick}
                            startIcon={<span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>+</span>}
                            sx={{
                                bgcolor: '#3B82F6',
                                color: 'white',
                                textTransform: 'none',
                                borderRadius: '8px',
                                px: 2.5,
                                py: 1,
                                height: 38,
                                fontSize: '0.9rem',
                                fontWeight: 600,
                                boxShadow: 'none',
                                '&:hover': {
                                    bgcolor: '#2563EB',
                                    boxShadow: 'none',
                                },
                            }}
                        >
                            {createButtonLabel}
                        </Button>
                    )}
                </Box>
            </Box>

            {/* Main Content */}
            <Box>{children}</Box>
        </Box>
    );
};

export default SettingsLayout;
