import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export function getSupabaseServerConfig(
  env: Record<string, string | undefined> = process.env
): SupabaseEnvConfig | null {
  if (typeof window !== "undefined") {
    throw new Error(
      "SECURITY VIOLATION: Server Supabase configuration must never be accessed in browser code."
    );
  }

  const url = (env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const anonKey = (
    env.SUPABASE_ANON_KEY ??
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    ""
  ).trim();
  const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

  if (!url || !serviceRoleKey) {
    return null;
  }

  return { url, anonKey, serviceRoleKey };
}

/**
 * Creates a server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Strictly guarded against client-side execution.
 */
export function createSupabaseServiceClient(
  env: Record<string, string | undefined> = process.env
): SupabaseClient | null {
  if (typeof window !== "undefined") {
    throw new Error(
      "SECURITY VIOLATION: createSupabaseServiceClient() cannot run in the browser."
    );
  }

  const config = getSupabaseServerConfig(env);
  if (!config) {
    return null;
  }

  return createClient(config.url, config.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Creates a server-side anon client solely for verifying Supabase user JWTs.
 */
export function createSupabaseAuthClient(
  env: Record<string, string | undefined> = process.env
): SupabaseClient | null {
  if (typeof window !== "undefined") {
    throw new Error(
      "SECURITY VIOLATION: createSupabaseAuthClient() server helper cannot run in the browser."
    );
  }

  const config = getSupabaseServerConfig(env);
  if (!config || !config.anonKey) {
    return null;
  }

  return createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
