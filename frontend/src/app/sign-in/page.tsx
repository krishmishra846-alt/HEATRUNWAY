"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Flame, Lock, ShieldAlert, UserCheck } from "lucide-react";
import { DEMO_IDENTITIES, isDemoModeEnabled, saveDemoSession } from "@/lib/auth";
import { DemoIdentity } from "@/lib/types";

export default function SignInPage() {
  const router = useRouter();
  const demoEnabled = isDemoModeEnabled();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleDemoEnter = (ident: DemoIdentity) => {
    saveDemoSession(ident);
    if (ident.role === "resident") router.push("/resident");
    else if (ident.role === "volunteer") router.push("/volunteer");
    else if (ident.role === "resource_manager") router.push("/coordinator/centres");
    else router.push("/coordinator");
  };

  const handleSupabaseSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setError(
        "Supabase Auth environment variables are not configured in this local build. Use the explicit Demo Mode role selector below."
      );
      return;
    }
    setError("Email/password sign-in requires valid Supabase project credentials.");
  };

  return (
    <div className="min-h-screen bg-[#0B1730] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center gap-2.5 font-semibold text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B1730]">
              <Flame className="h-5 w-5" />
            </span>
            <span className="text-2xl">
              Heat<span className="text-[#F59E0B]">Runway</span>
            </span>
          </Link>
          <p className="text-sm text-slate-300">
            Sign in to access your winter readiness workspace
          </p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-xl space-y-6">
          <form onSubmit={handleSupabaseSignIn} className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#18263D]">
              <Lock className="h-4 w-4 text-[#2F6FED]" />
              <span>Account Sign In</span>
            </div>

            {error && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-xs font-medium text-slate-700 mb-1">
                Email address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@community.org"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#18263D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              Sign in with Email
            </button>
          </form>

          {demoEnabled && (
            <div className="border-t border-slate-200 pt-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <UserCheck className="h-4 w-4 text-[#F59E0B]" /> Explicit Demo Mode
                </span>
                <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  SYNTHETIC DATA
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Choose a synthetic role to walk through the complete resident → coordinator → volunteer workflow:
              </p>
              <div className="grid grid-cols-1 gap-2">
                {DEMO_IDENTITIES.map((ident) => (
                  <button
                    key={ident.token}
                    type="button"
                    onClick={() => handleDemoEnter(ident)}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-left hover:border-[#2F6FED] hover:bg-[#EAF2FF]/60 transition-colors"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#18263D]">{ident.displayName}</p>
                      <p className="text-xs text-slate-500 capitalize">Role: {ident.role.replace("_", " ")}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#2F6FED]">Enter →</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
          <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
          For life-threatening emergencies, contact official emergency services immediately.
        </p>
      </div>
    </div>
  );
}
