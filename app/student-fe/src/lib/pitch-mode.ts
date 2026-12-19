/**
 * PITCH MODE (temporary, for the Excelearn pitch demo).
 *
 * When true, the STUDENT experience on the student portal focuses on
 * e-Courseware only:
 *  - sidebar shows only the e-Courseware menu (dashboard menu hidden too)
 *  - after login, students land on /e-Courseware instead of /dashboard
 *
 * Routes for other pages are NOT blocked — they just are not reachable from
 * the sidebar. Set to false after the pitch to restore the full navigation.
 */
export const PITCH_E_COURSEWARE_ONLY = true;
