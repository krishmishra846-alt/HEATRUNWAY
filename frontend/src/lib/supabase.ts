import { createClient, SupabaseClient } from "@supabase/supabase-js";

function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    // If user accidentally pasted dashboard URL: https://supabase.com/dashboard/project/<ref>
    if (parsed.hostname === "supabase.com") {
      const match = parsed.pathname.match(/\/project\/([a-z0-9]+)/i);
      if (match?.[1]) {
        return `https://${match[1]}.supabase.co`;
      }
    }
    // Strip any accidental trailing path like /rest/v1 or /auth/v1
    return parsed.origin;
  } catch {
    return trimmed;
  }
}

const SUPABASE_URL = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  "";

export interface SupabaseConfigStatus {
  configured: boolean;
  missingVars: string[];
  url: string;
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const missingVars: string[] = [];
  if (!SUPABASE_URL) missingVars.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!SUPABASE_KEY) missingVars.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  return {
    configured: missingVars.length === 0,
    missingVars,
    url: SUPABASE_URL,
  };
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}
