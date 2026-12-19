"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/api";

export default function OnboardingPage() {
  const router = useRouter();
  const { user, refreshProfile } = useAuth();
  const [emailNotif, setEmailNotif] = useState(true);
  const [skills, setSkills] = useState<string[]>(["welfare_check"]);
  const [zone, setZone] = useState("Demo Town North");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSkill = (skill: string) => {
    setSkills((prev) => (prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]));
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/v1/auth/onboarding", {
        method: "POST",
        body: JSON.stringify({
          notification_prefs: { email: emailNotif, in_app: true },
          skills,
          zone_name: zone,
          availability: "offline",
        }),
      });
      await refreshProfile();
      if (user?.role === "volunteer") router.push("/volunteer");
      else router.push("/resident");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save onboarding preferences");
    } finally {
      setSaving(false);
    }
  };

  const isVolunteer = user?.role === "volunteer";

  return (
    <div className="min-h-screen bg-[#071124] text-white flex items-center justify-center px-4 py-10">
      <form
        onSubmit={handleComplete}
        className="w-full max-w-xl rounded-3xl bg-white text-[#18263D] p-8 shadow-2xl space-y-6"
      >
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2FF] px-3 py-1 text-xs font-semibold text-[#2F6FED]">
            <ShieldCheck className="h-4 w-4" /> Account Onboarding
          </span>
          <h1 className="text-2xl font-bold">
            Welcome to HeatRunway{user?.fullName ? `, ${user.fullName}` : ""}
          </h1>
          <p className="text-sm text-slate-600">
            {isVolunteer
              ? "Review volunteer responsibilities and submit your skills for coordinator approval."
              : "Review how HeatRunway works, privacy protections, and notification preferences."}
          </p>
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">{error}</div>}

        {isVolunteer ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-2.5 text-xs text-amber-900">
              <Clock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>Pending Approval:</strong> New volunteer accounts remain restricted until an authorized
                coordinator reviews and approves your application.
              </span>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">Select your capabilities</span>
              <div className="flex flex-wrap gap-2">
                {["welfare_check", "transport", "supplies"].map((sk) => (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => toggleSkill(sk)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${
                      skills.includes(sk) ? "bg-[#2F6FED] text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {sk.replace(/_/g, " ")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Service area / zone</label>
              <input
                type="text"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs text-slate-700">
              <p className="flex items-center gap-2 font-semibold text-[#18263D]">
                <CheckCircle2 className="h-4 w-4 text-[#16A6A1]" /> How HeatRunway protects your privacy
              </p>
              <p>
                Your household readings are visible only to you and authorized human coordinators. Public maps
                never show exact personal addresses.
              </p>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={emailNotif}
                onChange={(e) => setEmailNotif(e.target.checked)}
              />
              <span>Receive email updates when a coordinator assigns assistance</span>
            </label>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-[#F59E0B] px-5 py-3 text-sm font-semibold text-[#0B1730] hover:bg-amber-400 disabled:opacity-50"
        >
          {saving ? "Saving..." : isVolunteer ? "Submit volunteer application" : "Continue to dashboard"}
        </button>
      </form>
    </div>
  );
}
