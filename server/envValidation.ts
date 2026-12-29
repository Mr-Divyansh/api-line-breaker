export interface EnvValidationResult {
  node_env: string;
  is_production: boolean;
  valid: boolean;
  errors: string[];
  warnings: string[];
  configured: {
    database_url: boolean;
    allowed_origins: boolean;
    app_url: boolean;
    vapid_public_key: boolean;
    vapid_private_key: boolean;
    vapid_subject: boolean;
    push_configured: boolean;
    demo_accounts_enabled: boolean;
  };
}

/**
 * Validates runtime environment variables without ever exposing secret values.
 * Separates development and production requirements cleanly.
 */
export function validateEnvironment(env: NodeJS.ProcessEnv = process.env): EnvValidationResult {
  const nodeEnv = (env.NODE_ENV || 'development').trim();
  const isProduction = nodeEnv === 'production';

  const hasDatabaseUrl = Boolean(env.DATABASE_URL?.trim());
  const hasAllowedOrigins = Boolean(env.ALLOWED_ORIGINS?.trim());
  const hasAppUrl = Boolean(env.APP_URL?.trim());
  const hasVapidPublic = Boolean(env.VAPID_PUBLIC_KEY?.trim());
  const hasVapidPrivate = Boolean(env.VAPID_PRIVATE_KEY?.trim());
  const hasVapidSubject = Boolean(env.VAPID_SUBJECT?.trim());
  const pushConfigured = hasVapidPublic && hasVapidPrivate && hasVapidSubject;
  const demoAccountsEnabled = !isProduction && env.ENABLE_DEMO_ACCOUNTS !== 'false';

  const errors: string[] = [];
  const warnings: string[] = [];

  if (isProduction) {
    if (!hasDatabaseUrl) {
      errors.push('DATABASE_URL is required in production. In-memory fallback is disabled.');
    }
    if (!hasAllowedOrigins) {
      warnings.push('ALLOWED_ORIGINS is not set; only same-origin browser requests will pass CORS.');
    }
    if (!hasAppUrl) {
      warnings.push('APP_URL is not set; canonical and social metadata URLs will use request host.');
    }
  } else {
    if (!hasDatabaseUrl) {
      warnings.push('DATABASE_URL is unset; running in development DEMO MODE using in-memory storage.');
    }
  }

  if ((hasVapidPublic || hasVapidPrivate || hasVapidSubject) && !pushConfigured) {
    warnings.push(
      'Incomplete Web Push configuration: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT must all be set.',
    );
  }

  return {
    node_env: nodeEnv,
    is_production: isProduction,
    valid: errors.length === 0,
    errors,
    warnings,
    configured: {
      database_url: hasDatabaseUrl,
      allowed_origins: hasAllowedOrigins,
      app_url: hasAppUrl,
      vapid_public_key: hasVapidPublic,
      vapid_private_key: hasVapidPrivate,
      vapid_subject: hasVapidSubject,
      push_configured: pushConfigured,
      demo_accounts_enabled: demoAccountsEnabled,
    },
  };
}
