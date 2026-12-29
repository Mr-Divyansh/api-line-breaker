/**
 * Lightweight server-side Supabase Auth verification helpers (zero external deps).
 * Verifies bearer access tokens directly against Supabase Auth `/auth/v1/user`
 * using only the public anon key, failing closed if env vars are unset or invalid.
 * Never exposes or reads SUPABASE_SERVICE_ROLE_KEY in client-facing responses.
 */

export interface SupabaseAuthPublicConfig {
  configured: boolean;
  url: string | null;
  anon_key: string | null;
}

export interface VerifiedSupabaseUser {
  id: string;
  email: string;
  name: string;
  email_verified: boolean;
  provider: string;
}

export function getSupabaseAuthPublicConfig(
  env: NodeJS.ProcessEnv = process.env,
): SupabaseAuthPublicConfig {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
  const configured = Boolean(url && anonKey && /^https?:\/\//i.test(url));
  return {
    configured,
    url: configured ? url : null,
    anon_key: configured ? anonKey : null,
  };
}

export async function verifySupabaseAccessToken(
  accessToken: string,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; user: VerifiedSupabaseUser } | { ok: false; code: string; error: string }> {
  const cfg = getSupabaseAuthPublicConfig(env);
  if (!cfg.configured || !cfg.url || !cfg.anon_key) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: 'Supabase Auth is not configured on this server.',
    };
  }

  const trimmed = accessToken.trim();
  if (!trimmed || trimmed.length < 20) {
    return {
      ok: false,
      code: 'INVALID_ACCESS_TOKEN',
      error: 'A valid Supabase access token is required.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetchImpl(`${cfg.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${trimmed}`,
        apikey: cfg.anon_key,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        ok: false,
        code: 'INVALID_ACCESS_TOKEN',
        error: 'Supabase rejected the provided sign-in token.',
      };
    }

    const payload = (await res.json()) as {
      id?: unknown;
      email?: unknown;
      email_confirmed_at?: unknown;
      app_metadata?: { provider?: unknown };
      user_metadata?: { full_name?: unknown; name?: unknown };
    };

    const id = typeof payload.id === 'string' ? payload.id.trim() : '';
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    if (!id || !email) {
      return {
        ok: false,
        code: 'INVALID_USER_PROFILE',
        error: 'Supabase user profile is missing a verified email address.',
      };
    }

    const rawName =
      (typeof payload.user_metadata?.full_name === 'string' && payload.user_metadata.full_name.trim()) ||
      (typeof payload.user_metadata?.name === 'string' && payload.user_metadata.name.trim()) ||
      email.split('@')[0];

    const provider =
      typeof payload.app_metadata?.provider === 'string'
        ? payload.app_metadata.provider.trim()
        : 'email';

    return {
      ok: true,
      user: {
        id,
        email,
        name: rawName.slice(0, 100),
        email_verified: Boolean(payload.email_confirmed_at),
        provider,
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      code: isAbort ? 'SUPABASE_TIMEOUT' : 'SUPABASE_UNREACHABLE',
      error: isAbort
        ? 'Timed out verifying sign-in with Supabase Auth.'
        : 'Could not reach Supabase Auth to verify sign-in.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
