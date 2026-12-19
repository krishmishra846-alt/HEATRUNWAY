"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { WinterScene3D } from "@/components/WinterScene3D";
import { DEMO_IDENTITIES, isDemoModeEnabled } from "@/lib/auth";
import { getSupabaseClient, getSupabaseConfigStatus } from "@/lib/supabase";
import { DemoIdentity } from "@/lib/types";

type AuthMode = "signin" | "signup" | "forgot";

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { score, label: "Weak", color: "bg-red-500" };
  if (score === 2) return { score, label: "Fair", color: "bg-amber-500" };
  if (score === 3) return { score, label: "Good", color: "bg-blue-500" };
  return { score, label: "Strong", color: "bg-emerald-500" };
}

function mapSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Invalid email or password. Please check your credentials and try again.";
  }
  if (lower.includes("email not confirmed")) {
    return "Your email address is not verified yet. Please check your inbox for the verification link.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Too many attempts. Please wait a moment before trying again.";
  }
  if (lower.includes("already registered")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (lower.includes("fetch")) {
    return "Unable to reach authentication service. Check your network connection.";
  }
  return message;
}

export default function SignInPage() {
  const router = useRouter();
  const { user, enterDemoRole, refreshProfile } = useAuth();
  const demoEnabled = isDemoModeEnabled();
  const configStatus = useMemo(() => getSupabaseConfigStatus(), []);

  const [mode, setMode] = useState<AuthMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [accountType, setAccountType] = useState<"resident" | "volunteer">("resident");
  const [consent, setConsent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user || user.isDemo) return;
    if (!user.onboardingCompleted) {
      router.replace("/onboarding");
    } else if (user.role === "volunteer") {
      router.replace("/volunteer");
    } else if (user.role === "coordinator") {
      router.replace("/coordinator");
    } else if (user.role === "resource_manager") {
      router.replace("/coordinator/centres");
    } else {
      router.replace("/resident");
    }
  }, [user, router]);

  const strength = getPasswordStrength(password);

  const handleDemoEnter = (ident: DemoIdentity) => {
    enterDemoRole(ident);
    if (ident.role === "resident") router.push("/resident");
    else if (ident.role === "volunteer") router.push("/volunteer");
    else if (ident.role === "resource_manager") router.push("/coordinator/centres");
    else router.push("/coordinator");
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(
        `Supabase Auth is not configured in this build (missing: ${configStatus.missingVars.join(", ")}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) {
        setError(mapSupabaseAuthError(authErr.message));
        return;
      }
      await refreshProfile();
      if (data.session) {
        router.replace("/resident");
      }
    } catch (err) {
      setError(err instanceof Error ? mapSupabaseAuthError(err.message) : "Sign-in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!consent) {
      setError("Please accept the terms and privacy notice to create an account.");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(
        `Supabase Auth is not configured in this build (missing: ${configStatus.missingVars.join(", ")}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const redirectTo =
        typeof window !== "undefined" ? `${window.location.origin}/onboarding` : undefined;
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirectTo,
          data: {
            full_name: fullName.trim(),
            account_type: accountType,
          },
        },
      });
      if (signUpErr) {
        setError(mapSupabaseAuthError(signUpErr.message));
        return;
      }

      if (data.session) {
        await refreshProfile();
        router.push("/onboarding");
      } else {
        setNotice(
          "Account created! Check your email for a verification link before signing in. " +
            (accountType === "volunteer"
              ? "Volunteer accounts also require coordinator approval after verification."
              : "")
        );
        setMode("signin");
      }
    } catch (err) {
      setError(err instanceof Error ? mapSupabaseAuthError(err.message) : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(
        `Supabase Auth is not configured in this build (missing: ${configStatus.missingVars.join(", ")}).`
      );
      return;
    }
    setSubmitting(true);
    try {
      const redirectTo =
        typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined;
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      if (resetErr) {
        setError(mapSupabaseAuthError(resetErr.message));
        return;
      }
      setNotice("If an account exists for that email, a password recovery link has been sent.");
    } finally {
      setSubmitting(false);
    }
  };

  const isSignUp = mode === "signup";

  return (
    <div className="min-h-screen bg-[#071124] text-white flex flex-col justify-center items-center px-4 py-8 relative overflow-hidden">
      {/* Top Bar */}
      <div className="w-full max-w-5xl flex items-center justify-between mb-6 z-10">
        <Link href="/" className="inline-flex items-center gap-2.5 font-semibold text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F59E0B] text-[#071124]">
            <Flame className="h-5 w-5" />
          </span>
          <span className="text-xl tracking-tight">
            Heat<span className="text-[#F59E0B]">Runway</span>
          </span>
        </Link>
        <Link href="/how-it-works" className="text-xs font-semibold text-slate-300 hover:text-white">
          How it works →
        </Link>
      </div>

      {/* Main 3D Split Card (Inspired by Login Form Animation reference video) */}
      <div className="w-full max-w-5xl rounded-3xl bg-white text-[#18263D] shadow-2xl overflow-hidden grid lg:grid-cols-12 relative z-10 min-h-[580px]">
        {/* Atmospheric 3D Panel */}
        <motion.div
          layout
          transition={{ type: "spring", stiffness: 220, damping: 28 }}
          className={`lg:col-span-5 relative bg-gradient-to-br from-[#0B1730] via-[#132746] to-[#1D4ED8] text-white p-8 flex flex-col justify-between overflow-hidden ${
            isSignUp ? "lg:order-2" : "lg:order-1"
          }`}
        >
          <WinterScene3D variant="orbs" className="absolute inset-0 w-full h-full pointer-events-none opacity-90" />

          <div className="relative z-10 space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase text-cyan-200">
              <ShieldCheck className="h-3.5 w-3.5" /> Winter Readiness Portal
            </span>
            <h1 className="text-3xl font-bold tracking-tight leading-tight">
              {isSignUp ? "HELLO, NEIGHBOR" : "WELCOME BACK"}
            </h1>
            <p className="text-sm text-blue-100/90 leading-relaxed">
              {isSignUp
                ? "Create your HeatRunway account to track indoor cooling during winter outages or apply to assist your community."
                : "Know when warmth will run out. Get help before it does."}
            </p>
          </div>

          <div className="relative z-10 pt-8 space-y-3">
            <p className="text-xs text-blue-100/80">
              {isSignUp ? "Already have an account?" : "New to HeatRunway?"}
            </p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setNotice(null);
                setMode(isSignUp ? "signin" : "signup");
              }}
              className="rounded-xl border border-white/30 bg-white/10 backdrop-blur px-5 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
            >
              {isSignUp ? "Sign in instead" : "Create an account"}
            </button>
          </div>
        </motion.div>

        {/* Form Surface */}
        <div className={`lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between ${isSignUp ? "lg:order-1" : "lg:order-2"}`}>
          <div className="space-y-5">
            {/* Mode Header + Explicit Sign In / Create Account Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {mode === "signup" ? (
                  <UserPlus className="h-5 w-5 text-[#2F6FED]" />
                ) : mode === "forgot" ? (
                  <KeyRound className="h-5 w-5 text-[#F59E0B]" />
                ) : (
                  <Lock className="h-5 w-5 text-[#2F6FED]" />
                )}
                <h2 className="text-xl font-bold text-[#18263D]">
                  {mode === "signup"
                    ? "Create account"
                    : mode === "forgot"
                    ? "Reset password"
                    : "Sign in"}
                </h2>
              </div>

              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode("signin");
                  }}
                  className={`rounded-lg px-3 py-1.5 transition-colors ${
                    mode === "signin" ? "bg-white text-[#18263D] shadow-xs" : "text-slate-600 hover:text-[#18263D]"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode("signup");
                  }}
                  className={`rounded-lg px-3 py-1.5 transition-colors ${
                    mode === "signup" ? "bg-white text-[#18263D] shadow-xs" : "text-slate-600 hover:text-[#18263D]"
                  }`}
                >
                  Create account
                </button>
              </div>
            </div>

            {!configStatus.configured && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Supabase Auth is not fully configured.</strong> Missing:{" "}
                  <code>{configStatus.missingVars.join(", ")}</code>. Real email/password sign-in requires
                  configuring these environment variables.
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            <AnimatePresence mode="wait">
              {mode === "signin" && (
                <motion.form
                  key="signin"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.2 }}
                  onSubmit={handleSignIn}
                  className="space-y-4"
                >
                  <div>
                    <label htmlFor="signin-email" className="block text-xs font-semibold text-slate-700 mb-1">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        id="signin-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@community.org"
                        className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="signin-password" className="block text-xs font-semibold text-slate-700">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setMode("forgot");
                        }}
                        className="text-xs font-semibold text-[#2F6FED] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="signin-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-10 text-sm"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !configStatus.configured}
                    className="w-full rounded-xl bg-[#2F6FED] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    {submitting ? "Signing in..." : "Sign in"}
                  </button>

                  <p className="text-center text-xs text-slate-600">
                    Don&apos;t have an account?{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setNotice(null);
                        setMode("signup");
                      }}
                      className="font-semibold text-[#2F6FED] hover:underline"
                    >
                      Create account
                    </button>
                  </p>
                </motion.form>
              )}

              {mode === "signup" && (
                <motion.form
                  key="signup"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.2 }}
                  onSubmit={handleSignUp}
                  className="space-y-3.5"
                >
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="signup-name" className="block text-xs font-semibold text-slate-700 mb-1">
                        Full name
                      </label>
                      <input
                        id="signup-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Jordan Taylor"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="signup-email" className="block text-xs font-semibold text-slate-700 mb-1">
                        Email address
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="jordan@example.com"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-700 mb-1.5">Account type</span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setAccountType("resident")}
                        className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                          accountType === "resident"
                            ? "border-[#2F6FED] bg-[#EAF2FF] text-[#18263D]"
                            : "border-slate-200 text-slate-600"
                        }`}
                      >
                        <strong className="block">Resident</strong>
                        <span className="text-[11px] text-slate-500">Immediate access</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccountType("volunteer")}
                        className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                          accountType === "volunteer"
                            ? "border-[#2F6FED] bg-[#EAF2FF] text-[#18263D]"
                            : "border-slate-200 text-slate-600"
                        }`}
                      >
                        <strong className="block">Volunteer</strong>
                        <span className="text-[11px] text-slate-500">Requires coordinator approval</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="signup-pw" className="block text-xs font-semibold text-slate-700 mb-1">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="signup-pw"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Min. 8 characters"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-9 text-sm"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label="Toggle password visibility"
                          className="absolute right-2.5 top-2.5 text-slate-400"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="signup-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
                        Confirm password
                      </label>
                      <input
                        id="signup-confirm"
                        type={showPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                  </div>

                  {password && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full transition-all ${strength.color}`}
                          style={{ width: `${(strength.score / 4) * 100}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">Password strength: {strength.label}</p>
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5"
                      required
                    />
                    <span>
                      I accept the HeatRunway privacy notice and understand this is a community preparedness
                      tool, not an emergency-dispatch replacement.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting || !configStatus.configured}
                    className="w-full rounded-xl bg-[#F59E0B] px-4 py-2.5 text-sm font-semibold text-[#0B1730] hover:bg-amber-400 disabled:opacity-50"
                  >
                    {submitting ? "Creating account..." : "Create account"}
                  </button>
                </motion.form>
              )}

              {mode === "forgot" && (
                <motion.form
                  key="forgot"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onSubmit={handleForgotPassword}
                  className="space-y-4"
                >
                  <p className="text-xs text-slate-600">
                    Enter your account email and we will send a password recovery link.
                  </p>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@community.org"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    required
                  />
                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      disabled={submitting || !configStatus.configured}
                      className="rounded-xl bg-[#2F6FED] px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {submitting ? "Sending..." : "Send reset link"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("signin")}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Back to sign in
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>

          {/* Explicit Separated Demo Mode */}
          {demoEnabled && (
            <div className="mt-6 border-t border-slate-200 pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <UserCheck className="h-3.5 w-3.5 text-[#F59E0B]" /> Explicit Demo Mode
                </span>
                <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  SIMULATED ACCOUNTS
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_IDENTITIES.map((ident) => (
                  <button
                    key={ident.token}
                    type="button"
                    onClick={() => handleDemoEnter(ident)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-[#2F6FED] hover:bg-[#EAF2FF]/60 transition-colors"
                  >
                    <p className="text-xs font-bold text-[#18263D] truncate">{ident.displayName}</p>
                    <p className="text-[10px] text-slate-500 capitalize">{ident.role.replace("_", " ")}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="mt-6 text-xs text-slate-400 text-center z-10">
        For life-threatening emergencies, call official emergency services (911 / 112) immediately.
      </p>
    </div>
  );
}
