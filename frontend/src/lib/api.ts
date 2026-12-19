import { getSavedDemoSession } from "./auth";
import { getSupabaseClient } from "./supabase";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

async function resolveAuthHeader(overrideToken?: string): Promise<Record<string, string>> {
  if (overrideToken) {
    if (overrideToken.startsWith("demo-")) {
      return { "X-Demo-User": overrideToken };
    }
    return { Authorization: `Bearer ${overrideToken}` };
  }

  // 1. Prefer real Supabase session JWT
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (accessToken) {
      return { Authorization: `Bearer ${accessToken}` };
    }
  }

  // 2. Explicit Demo Mode fallback only if Demo Mode is enabled and selected
  const demo = getSavedDemoSession();
  if (demo?.token) {
    return { "X-Demo-User": demo.token };
  }

  return {};
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  overrideToken?: string
): Promise<T> {
  const authHeaders = await resolveAuthHeader(overrideToken);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...authHeaders,
    ...(options.headers as Record<string, string> | undefined),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) {
        detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // ignore json parse error
    }
    throw new Error(detail);
  }

  return (await res.json()) as T;
}
