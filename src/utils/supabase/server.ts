import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

/**
 * Creates a server-side Supabase client for Node/Express.
 *
 * Intended for server-side Supabase database/realtime operations.
 * User authentication continues to use the existing Express session
 * flow (server/supabaseAuth.ts verifies bearer tokens against
 * Supabase Auth via raw fetch); this client is for direct Supabase
 * access from the server.
 *
 * Reads SUPABASE_URL and SUPABASE_ANON_KEY from server environment.
 * Never reads or exposes SUPABASE_SERVICE_ROLE_KEY.
 */
export const createClient = (): ReturnType<typeof createSupabaseClient> => {
  return createSupabaseClient(supabaseUrl!, supabaseKey!);
};