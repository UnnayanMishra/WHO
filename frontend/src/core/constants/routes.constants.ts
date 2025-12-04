/**
 * Route path constants
 * Centralized route definitions for type-safe navigation
 */
export const ROUTES = {
    HOME: '/',
    LOGIN: '/login',
    REGISTER: '/register',
    DASHBOARD: '/dashboard',
    PROJECTS: '/projects',
    PROJECT_EDIT: '/projects/:id/edit',
    PROJECT_UPLOAD_RFP: '/projects/:id/upload-rfp',
    PROJECT_UPLOAD_VENDORS: '/projects/:id/upload-vendors',
    USERS: '/user',
    PROFILE: '/profile',
    SETTINGS: '/settings',
    SHOWCASE: '/showcase',
    DOCS: '/docs',
    UNAUTHORIZED: '/unauthorized',
    NOT_FOUND: '*',
    CONFIGURATION_LIST: '/configuration',
    CATEGORY_MANAGEMENT: '/configuration/category',
    EVALUATION_CRITERIA_MANAGEMENT: '/configuration/evaluation-criteria',
    TAG_MANAGEMENT: '/configuration/tag',
} as const;

export type RouteKey = keyof typeof ROUTES;
export type RoutePath = typeof ROUTES[RouteKey];
