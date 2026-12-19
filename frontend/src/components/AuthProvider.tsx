"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { clearDemoSession, getSavedDemoSession, saveDemoSession } from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabase";
import { DemoIdentity, UserRole } from "@/lib/types";

export interface AuthUserProfile {
  id: string;
  role: UserRole;
  displayName: string;
  fullName: string;
  email: string | null;
  approvalStatus: "approved" | "pending_approval" | "rejected";
  onboardingCompleted: boolean;
  isDemo: boolean;
  initials: string;
}

interface AuthContextValue {
  user: AuthUserProfile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  enterDemoRole: (ident: DemoIdentity) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshProfile: async () => {},
  enterDemoRole: () => {},
  signOut: async () => {},
});

function toInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || "HR";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    try {
      const supabase = getSupabaseClient();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          try {
            const me = await apiFetch<{
              id: string;
              role: UserRole;
              display_name: string;
              full_name: string;
              email: string | null;
              approval_status: "approved" | "pending_approval" | "rejected";
              onboarding_completed: boolean;
            }>("/api/v1/auth/me", {}, data.session.access_token);
            setUser({
              id: me.id,
              role: me.role,
              displayName: me.display_name,
              fullName: me.full_name,
              email: me.email,
              approvalStatus: me.approval_status,
              onboardingCompleted: me.onboarding_completed,
              isDemo: false,
              initials: toInitials(me.full_name || me.display_name),
            });
            return;
          } catch {
            // If backend /api/v1/auth/me cannot verify yet (e.g. SUPABASE_URL pending on backend),
            // preserve the authenticated Supabase session rather than silently dropping to null.
            const supaUser = data.session.user;
            const meta = (supaUser.user_metadata || {}) as Record<string, unknown>;
            const appMeta = (supaUser.app_metadata || {}) as Record<string, unknown>;
            const rawRole = String(appMeta.role || meta.account_type || "resident");
            const safeRole: UserRole =
              rawRole === "coordinator" || rawRole === "resource_manager" || rawRole === "volunteer"
                ? rawRole
                : "resident";
            const fullName = String(meta.full_name || supaUser.email || "User");
            setUser({
              id: supaUser.id,
              role: safeRole,
              displayName: fullName,
              fullName,
              email: supaUser.email ?? null,
              approvalStatus: safeRole === "volunteer" ? "pending_approval" : "approved",
              onboardingCompleted: false,
              isDemo: false,
              initials: toInitials(fullName),
            });
            return;
          }
        }
      }

      const demo = getSavedDemoSession();
      if (demo) {
        setUser({
          id: demo.token,
          role: demo.role,
          displayName: demo.displayName,
          fullName: demo.displayName,
          email: null,
          approvalStatus: "approved",
          onboardingCompleted: true,
          isDemo: true,
          initials: demo.initials,
        });
        return;
      }

      setUser(null);
    } catch {
      const demo = getSavedDemoSession();
      if (demo) {
        setUser({
          id: demo.token,
          role: demo.role,
          displayName: demo.displayName,
          fullName: demo.displayName,
          email: null,
          approvalStatus: "approved",
          onboardingCompleted: true,
          isDemo: true,
          initials: demo.initials,
        });
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void loadSession());
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void loadSession();
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [loadSession]);

  const enterDemoRole = (ident: DemoIdentity) => {
    saveDemoSession(ident);
    setUser({
      id: ident.token,
      role: ident.role,
      displayName: ident.displayName,
      fullName: ident.displayName,
      email: null,
      approvalStatus: "approved",
      onboardingCompleted: true,
      isDemo: true,
      initials: ident.initials,
    });
  };

  const signOut = async () => {
    clearDemoSession();
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, refreshProfile: loadSession, enterDemoRole, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
