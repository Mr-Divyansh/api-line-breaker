import type { AppView } from './format';
import type { UserRole } from '../types';

export interface LoginFieldErrors {
  email?: string;
  password?: string;
}

export interface LoginValidationResult {
  ok: boolean;
  normalizedEmail: string;
  fieldErrors: LoginFieldErrors;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validates staff sign-in fields on the client before submitting to /api/v1/auth/login.
 * Mirrors backend constraints without substituting defaults or accepting empty inputs.
 */
export function validateStaffLoginForm(
  email: string,
  password: string,
): LoginValidationResult {
  const normalizedEmail = email.trim().toLowerCase();
  const fieldErrors: LoginFieldErrors = {};

  if (!normalizedEmail) {
    fieldErrors.email = 'Please enter your staff email address.';
  } else if (!EMAIL_PATTERN.test(normalizedEmail)) {
    fieldErrors.email = 'Please enter a valid email address (e.g., name@hospital.demo).';
  }

  if (!password) {
    fieldErrors.password = 'Please enter your password.';
  } else if (password.length > 128) {
    fieldErrors.password = 'Password must be 128 characters or fewer.';
  }

  return {
    ok: Object.keys(fieldErrors).length === 0,
    normalizedEmail,
    fieldErrors,
  };
}

/**
 * Resolves the default authenticated workspace view for a given staff role.
 */
export function getDashboardViewForRole(role: UserRole): AppView {
  switch (role) {
    case 'Admin':
      return 'admin';
    case 'Doctor':
      return 'doctor';
    case 'Receptionist':
      return 'reception';
    case 'Patient':
      return 'patient';
    default:
      return 'home';
  }
}

/**
 * Returns a plain-language label for a staff or patient workspace view.
 */
export function getWorkspaceLabel(view: AppView): string {
  switch (view) {
    case 'admin':
      return 'Admin Console';
    case 'doctor':
      return 'Doctor Queue';
    case 'reception':
      return 'Reception Desk';
    case 'patient':
      return 'Patient Portal';
    default:
      return 'Portal';
  }
}

/**
 * Mirrors server-side RBAC rules for protected workspace routes.
 */
export function canAccessWorkspaceView(role: UserRole, view: AppView): boolean {
  if (view === 'admin') return role === 'Admin';
  if (view === 'doctor') return role === 'Doctor' || role === 'Admin';
  if (view === 'reception') return role === 'Receptionist' || role === 'Admin';
  if (view === 'patient') return role === 'Patient';
  return true;
}

/**
 * Converts API error responses into clear, user-friendly login feedback without leaking internals.
 */
export function mapAuthErrorMessage(
  status?: number,
  code?: string,
  serverMessage?: string,
): string {
  if (code === 'INVALID_CREDENTIALS' || status === 401) {
    return 'Incorrect email or password. Please double-check your details and try again.';
  }
  if (code === 'RATE_LIMITED' || status === 429) {
    return serverMessage || 'Too many sign-in attempts. Please wait a moment before trying again.';
  }
  if (code === 'CSRF_REJECTED' || status === 403) {
    return 'This request could not be verified. Please refresh the page and try again.';
  }
  if (code === 'VALIDATION_ERROR' || status === 400) {
    return serverMessage || 'Please enter a valid staff email and password.';
  }
  if (status && status >= 500) {
    return 'The sign-in service is temporarily unavailable. Please try again in a moment.';
  }
  return serverMessage || 'Unable to sign in. Please check your connection and try again.';
}
