/**
 * Configuration List Page
 * Main page with sidebar navigation and content panel matching Figma design
 */
import React, { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box } from '@mui/material';
import { ConfigurationSidebar, ConfigurationType } from '../components/ConfigurationSidebar';
import { CategoryManagementContent } from '../../category/components/CategoryManagementContent';
import EvaluationCriteriaManagement from '../../evaluation-criteria/pages/EvaluationCriteriaManagement';
import TagManagement from '../../tag/pages/TagManagement';

/**
 * Configuration List Page Component
 * Implements the two-panel layout: sidebar navigation + content area
 * Matches Figma design with left sidebar and right content panel
 * @returns JSX Element
 */
const ConfigurationList: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const [selectedType, setSelectedType] = useState<ConfigurationType>(() => {
        const type = searchParams.get('type') as ConfigurationType;
        return type && ['category', 'evaluation-criteria', 'tag'].includes(type) ? type : 'category';
    });

    /**
     * Update URL when type changes
     */
    useEffect(() => {
        setSearchParams({ type: selectedType }, { replace: true });
    }, [selectedType, setSearchParams]);

    /**
     * Handle configuration type selection
     */
    const handleSelectType = useCallback((type: ConfigurationType) => {
        setSelectedType(type);
    }, []);

    /**
     * Render the content based on selected type
     */
    const renderContent = () => {
        switch (selectedType) {
            case 'category':
                return <CategoryManagementContent />;
            case 'evaluation-criteria':
                return <EvaluationCriteriaManagement />;
            case 'tag':
                return <TagManagement />;
            default:
                return <CategoryManagementContent />;
        }
    };

    return (
        <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
            {/* Left Sidebar */}
            <ConfigurationSidebar selectedType={selectedType} onSelect={handleSelectType} />

            {/* Right Content Panel */}
            <Box
                sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    bgcolor: 'background.default',
                    overflow: 'hidden',
                }}
            >
                {renderContent()}
            </Box>
        </Box>
    );
};

export default ConfigurationList;
