
import { createClient } from '@supabase/supabase-js';

// Helper to safely access environment variables in different build environments (Vite, CRA, Node)
const getEnvVar = (key: string): string | undefined => {
  // 1. Check import.meta.env (Vite standard)
  // @ts-ignore
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
    // @ts-ignore
    return import.meta.env[key];
  }

  // 2. Check process.env (CRA / Node standard)
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return process.env[key];
  }

  return undefined;
};

// Try to find the variables using common naming conventions
// Priority: REACT_APP_ > VITE_ > plain name > Fallback (Hardcoded from Chat History)
export const SUPABASE_URL =
  getEnvVar('REACT_APP_SUPABASE_URL') ||
  getEnvVar('VITE_SUPABASE_URL') ||
  getEnvVar('SUPABASE_URL') ||
  "https://rfeezaayzcujxccixpnv.supabase.co";

export const SUPABASE_ANON_KEY =
  getEnvVar('REACT_APP_SUPABASE_ANON_KEY') ||
  getEnvVar('VITE_SUPABASE_ANON_KEY') ||
  getEnvVar('SUPABASE_ANON_KEY') ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJmZWV6YWF5emN1anhjY2l4cG52Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM1NjgwMzYsImV4cCI6MjA3OTE0NDAzNn0.CxTjQ0_gI5nDs879-1Yre5wredxbLc--vI2DbQX1KrM";

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    "Supabase credentials missing. Please set REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY in your environment variables."
  );
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

/**
 * Diagnostic function to check if Supabase is reachable.
 */
export const checkConnection = async (): Promise<{ connected: boolean; latency?: number; error?: string }> => {
  const start = performance.now();
  try {
    // We fetch the lightest possible data, usually the health check or a public table head
    // Since we might not have public tables, we assume the auth endpoint is up.
    const { error } = await supabase.from('shops').select('count', { count: 'exact', head: true });

    const end = performance.now();

    // It's okay if RLS blocks the select (error 401/403), we just want to know if we reached the server.
    // A connection error usually manifests as a network error (status 0) or timeout.
    if (error && error.code !== 'PGRST116' && error.code !== '42501') {
      // 42501 is RLS violation, which means we DID connect to DB, just weren't allowed to read.
      return { connected: true, latency: end - start, error: `DB Reachable but RLS blocked: ${error.message}` };
    }

    return { connected: true, latency: end - start };
  } catch (err: any) {
    return { connected: false, error: err.message };
  }
};
