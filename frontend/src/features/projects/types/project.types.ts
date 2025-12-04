/**
 * RFP Project type definitions
 * Contains all interfaces, enums, and types for project management
 */

/**
 * RFP Type enumeration
 * Defines the types of RFP projects
 */
export enum RfpType {
  TECHNICAL = 'Technical',
  COMMERCIAL = 'Commercial',
  COMBINED = 'Combined',
}

/**
 * User Role enumeration
 * Defines the roles users can have in a project
 */
export enum UserRole {
  RFP_MANAGER = 'RFP Manager',
  PANEL_MEMBER = 'Panel Member',
}

/**
 * Project Status enumeration
 * Defines the possible statuses of a project
 */
export enum ProjectStatus {
  NEW = 'New',
  IN_PROGRESS = 'In Progress',
  COMPLETED = 'Completed',
}

/**
 * User interface
 * Represents a user with access to a project
 */
export interface ProjectUser {
  /**
   * User's email address
   */
  email: string;
  /**
   * User's role in the project
   */
  role: UserRole;
  /**
   * User's ID (optional, used for API operations like delete)
   */
  user_id?: string;
}

/**
 * Project interface
 * Represents an RFP project entity
 */
export interface Project {
  /**
   * Unique identifier for the project
   */
  id: string;
  /**
   * Project name (mandatory)
   */
  projectName: string;
  /**
   * Project description (optional)
   */
  description?: string;
  /**
   * Due date for the project (mandatory)
   */
  dueDate: string; // ISO date string
  /**
   * Type of RFP (mandatory)
   */
  rfpType: RfpType;
  /**
   * List of users with access to the project
   * Note: This may be undefined when fetching from list endpoint (only members_count is provided)
   * Full project details endpoint includes this array
   */
  users?: ProjectUser[];
  /**
   * Current status of the project
   */
  status: ProjectStatus;
  /**
   * Timestamp when the project was created
   */
  createdAt: string; // ISO date string
  /**
   * Timestamp when the project was last updated
   */
  updatedAt: string; // ISO date string
  /**
   * Soft delete flag
   */
  deleted?: boolean;
}

/**
 * Member interface for API request
 * Represents a project member with email and role
 */
export interface ProjectMember {
  /**
   * User's email address
   */
  email: string;
  /**
   * Project role in API format (rfp_manager, panel_member)
   */
  project_role: 'rfp_manager' | 'panel_member';
}

/**
 * Create Project Request (API Payload)
 * Data required to create a new project - matches API schema
 */
export interface CreateProjectApiRequest {
  /**
   * Category ID (mandatory)
   */
  category_id: string;
  /**
   * Project description (optional)
   */
  description: string;
  /**
   * Due date for the project (mandatory) - format: YYYY-MM-DD
   */
  due_date: string;
  /**
   * Project name (mandatory)
   */
  name: string;
  /**
   * Array of project members with email and project_role
   */
  members: ProjectMember[];
}

/**
 * Create Project Request
 * Data required to create a new project (internal format)
 */
export interface CreateProjectRequest {
  /**
   * Project name (mandatory)
   */
  projectName: string;
  /**
   * Project description (optional)
   */
  description?: string;
  /**
   * Due date for the project (mandatory)
   */
  dueDate: string; // ISO date string
  /**
   * Category ID (mandatory)
   */
  category_id: string;
  /**
   * List of users with access to the project
   */
  users: ProjectUser[];
  /**
   * RFP Manager email (optional - if not provided, will use current user's email)
   */
  rfp_manager_email?: string;
}

/**
 * Update Project Request
 * Data required to update an existing project
 */
export interface UpdateProjectRequest {
  /**
   * Project name
   */
  projectName?: string;
  /**
   * Project description
   */
  description?: string;
  /**
   * Due date for the project
   */
  dueDate?: string; // ISO date string
  /**
   * Type of RFP
   */
  rfpType?: RfpType;
  /**
   * Category ID (replaces rfpType)
   */
  category_id?: string;
  /**
   * List of users with access to the project
   */
  users?: ProjectUser[];
  /**
   * Project status (used for status transitions)
   */
  status?: ProjectStatus;
}

/**
 * Uploaded Document interface
 */
export interface UploadedDocument {
  /**
   * Document ID
   */
  id: string;
  /**
   * Document name
   */
  name: string;
  /**
   * File size in bytes
   */
  size: number;
  /**
   * File type
   */
  type: string;
  /**
   * File object
   */
  file: File;
  /**
   * Uploaded by user name (from API)
   */
  uploaded_by_name?: string;
  /**
   * Created at timestamp (from API)
   */
  created_at?: string;
  /**
   * Document URL for viewing/downloading (from API)
   */
  url?: string;
}

/**
 * Eligibility/Evaluation Criteria interface
 */
export interface Criteria {
  /**
   * Criteria name
   */
  name: string;
  /**
   * Criteria description
   */
  description: string;
  /**
   * Additional details
   */
  details?: string;
  /**
   * Maximum points for evaluation criteria
   */
  max_points?: number;
}

/**
 * Vendor interface
 */
export interface Vendor {
  /**
   * Vendor ID
   */
  id: string;
  /**
   * Vendor name
   */
  name: string;
  /**
   * Vendor tag
   */
  tag?: string;
  /**
   * Documents associated with vendor
   */
  documents: UploadedDocument[];
  /**
   * Eligibility test result
   */
  eligibilityStatus?: 'Passed' | 'Failed' | 'Pending';
  /**
   * Eligibility test failure reason (if failed)
   */
  eligibilityFailureReason?: string;
}

/**
 * Project Form Values
 * Form data structure for create/edit forms
 */
export interface ProjectFormValues {
  projectName: string;
  description: string;
  dueDate: Date | null;
  category_id: string;
  users: ProjectUser[];
  /**
   * RFP documents
   */
  rfpDocuments?: UploadedDocument[];
  /**
   * Eligibility criteria
   */
  eligibilityCriteria?: Criteria[];
  /**
   * Evaluation criteria
   */
  evaluationCriteria?: Criteria[];
  /**
   * Score criteria
   */
  scoreCriteria?: Criteria[];
  /**
   * Scoring guideline file
   */
  scoringGuideline?: UploadedDocument;
  /**
   * Vendor proposals
   */
  vendors?: Vendor[];
}

