"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("Supabase Auth is not configured.");
      return;
    }
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) {
      setError("Your reset link may have expired or is invalid. Request a new one from Sign In.");
      return;
    }
    setDone(true);
    setTimeout(() => router.push("/sign-in"), 1500);
  };

  return (
    <div className="min-h-screen bg-[#071124] flex items-center justify-center px-4">
      <form onSubmit={handleUpdate} className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#18263D] font-bold text-lg">
          <KeyRound className="h-5 w-5 text-[#2F6FED]" />
          <h1>Set a new password</h1>
        </div>
        {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800">{error}</div>}
        {done && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
            Password updated! Redirecting to sign in...
          </div>
        )}
        <input
          type="password"
          placeholder="New password (min 8 chars)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          required
        />
        <input
          type="password"
          placeholder="Confirm new password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          required
        />
        <button
          type="submit"
          className="w-full rounded-xl bg-[#2F6FED] py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Update password
        </button>
        <Link href="/sign-in" className="block text-center text-xs text-slate-500 hover:underline">
          Back to sign in
        </Link>
      </form>
    </div>
  );
}
