/**
 * Custom hook for managing project modal states
 * Handles opening/closing of Create and Edit project modals
 * All modal state management logic is centralized here
 */
import { useState, useCallback } from 'react';
import { Project } from '../types/project.types';

/**
 * Payload for opening modals with optional project data
 */
export interface ProjectModalPayload {
  /**
   * Project ID (optional)
   */
  id?: string;
  /**
   * Project name (optional)
   */
  name?: string;
  /**
   * Full project object (optional)
   */
  project?: Project;
}

/**
 * Return type for useProjectModals hook
 */
export interface UseProjectModalsReturn {
  /**
   * Whether create modal is open
   */
  isCreateModalOpen: boolean;
  /**
   * Whether edit modal is open
   */
  isEditModalOpen: boolean;
  /**
   * Selected project for edit modal
   */
  selectedProject: Project | null;
  /**
   * Opens create modal (optionally with project data)
   * @param payload - Optional project data to pre-populate
   */
  openCreateModal: (payload?: ProjectModalPayload) => void;
  /**
   * Opens edit modal with project data
   * @param payload - Project data (required for edit)
   */
  openEditModal: (payload: ProjectModalPayload) => void;
  /**
   * Closes create modal
   */
  closeCreateModal: () => void;
  /**
   * Closes edit modal
   */
  closeEditModal: () => void;
  /**
   * Closes all modals
   */
  closeAllModals: () => void;
}

/**
 * Custom hook for managing project modal states
 * Provides centralized state management for Create and Edit project modals
 * @returns Modal state and handlers
 */
export const useProjectModals = (): UseProjectModalsReturn => {
  // Modal open states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  
  // Selected project for edit modal
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  /**
   * Opens create modal
   * Can optionally receive project data to pre-populate the form
   * @param payload - Optional project data
   */
  const openCreateModal = useCallback((payload?: ProjectModalPayload) => {
    // If project is provided, set it for potential use in create wizard
    if (payload?.project) {
      setSelectedProject(payload.project);
    }
    setIsCreateModalOpen(true);
    // Ensure edit modal is closed
    setIsEditModalOpen(false);
  }, []);

  /**
   * Opens edit modal with project data
   * Requires project data to be provided
   * @param payload - Project data (must include project or id)
   */
  const openEditModal = useCallback((payload: ProjectModalPayload) => {
    // Validate that we have project data
    if (!payload.project && !payload.id) {
      return;
    }

    // If full project object is provided, use it
    if (payload.project) {
      setSelectedProject(payload.project);
    } else if (payload.id) {
      // If only ID is provided, create a minimal project object
      // Note: In a real scenario, you might want to fetch the full project here
      setSelectedProject({
        id: payload.id,
        projectName: payload.name || '',
        dueDate: new Date().toISOString(),
        rfpType: 'Technical' as any, // Default value
        status: 'New' as any, // Default value
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as Project);
    }

    setIsEditModalOpen(true);
    // Ensure create modal is closed
    setIsCreateModalOpen(false);
  }, []);

  /**
   * Closes create modal
   */
  const closeCreateModal = useCallback(() => {
    setIsCreateModalOpen(false);
    // Clear selected project if it was set for create modal
    setSelectedProject(null);
  }, []);

  /**
   * Closes edit modal
   */
  const closeEditModal = useCallback(() => {
    setIsEditModalOpen(false);
    setSelectedProject(null);
  }, []);

  /**
   * Closes all modals
   */
  const closeAllModals = useCallback(() => {
    setIsCreateModalOpen(false);
    setIsEditModalOpen(false);
    setSelectedProject(null);
  }, []);

  return {
    isCreateModalOpen,
    isEditModalOpen,
    selectedProject,
    openCreateModal,
    openEditModal,
    closeCreateModal,
    closeEditModal,
    closeAllModals,
  };
};


