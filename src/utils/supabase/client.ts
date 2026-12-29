import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Creates a browser-side Supabase client.
 *
 * Intended for use in Vite/React client components only.
 * Auth session management remains handled by the existing Express
 * HttpOnly cookie flow (server/supabaseAuth.ts); this client is for
 * direct Supabase database/realtime operations from the browser.
 */
export const createClient = (): ReturnType<typeof createSupabaseClient> => {
  return createSupabaseClient(supabaseUrl!, supabaseAnonKey!);
};