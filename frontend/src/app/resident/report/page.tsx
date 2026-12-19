"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { apiFetch } from "@/lib/api";
import { enqueueOfflineReport } from "@/lib/offlineQueue";
import { AssistanceRequestSummary } from "@/lib/types";

export default function ResidentReportPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);

  const [incidentType, setIncidentType] = useState("Power outage / Heating unavailable");
  const [currentTempC, setCurrentTempC] = useState("18.4");
  const [earlierTempC, setEarlierTempC] = useState("19.2");
  const [elapsedMinutes, setElapsedMinutes] = useState("30");
  const [hasBackupHeat, setHasBackupHeat] = useState(false);
  const [insulation, setInsulation] = useState<"poor" | "average" | "good">("average");
  const [requestType, setRequestType] = useState<"welfare_check" | "transport" | "supplies">("transport");

  const [targetTempC, setTargetTempC] = useState("15.0");
  const [outdoorTempC, setOutdoorTempC] = useState("-12.0");
  const [approximateZone, setApproximateZone] = useState("Demo Town North");
  const [immediateDanger, setImmediateDanger] = useState(false);
  const [consent, setConsent] = useState(false);
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineSaved, setOfflineSaved] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const curr = parseFloat(currentTempC);
    const prev = parseFloat(earlierTempC);
    const dt = parseFloat(elapsedMinutes);
    const target = parseFloat(targetTempC);
    const outdoor = parseFloat(outdoorTempC);

    if (Number.isNaN(curr) || Number.isNaN(prev) || Number.isNaN(dt) || dt <= 0) {
      setError("Please enter valid numeric temperatures and a positive time interval.");
      return;
    }
    if (!consent) {
      setError("Please confirm consent so a human coordinator can review your request.");
      return;
    }

    const payload = {
      incident_type: incidentType,
      current_temp_c: curr,
      earlier_temp_c: prev,
      elapsed_minutes: dt,
      outdoor_temp_c: Number.isNaN(outdoor) ? null : outdoor,
      target_temp_c: Number.isNaN(target) ? 15.0 : target,
      has_backup_heat: hasBackupHeat,
      insulation_context: insulation,
      request_type: requestType,
      immediate_danger: immediateDanger,
      approximate_zone: approximateZone,
      consent,
      notes_minimized: notes,
    };

    setSubmitting(true);
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflineReport(payload);
        setOfflineSaved(true);
        return;
      }

      const res = await apiFetch<{ request: AssistanceRequestSummary }>(
        "/api/v1/requests",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
        "demo-resident"
      );

      if (res.request.estimate?.id) {
        router.push(`/resident/estimate/${res.request.estimate.id}`);
      } else {
        router.push("/resident/requests");
      }
    } catch (err) {
      // If network error, queue offline honestly
      if (err instanceof TypeError) {
        await enqueueOfflineReport(payload);
        setOfflineSaved(true);
      } else {
        setError(err instanceof Error ? err.message : "Failed to submit report");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell role="resident">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#18263D]">Report a winter emergency</h1>
          <p className="text-sm text-slate-500">
            Tell us what is happening so a human coordinator can review your request.
          </p>
        </div>

        {offlineSaved && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Pending sync — not yet received by the response team.</strong> Your report is saved
            locally in IndexedDB and will need to sync when connectivity returns.
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#18263D]">
                {step === 1 ? "01 Situation" : "02 Planning Threshold & Consent"}
              </h2>
              <span className="rounded-full bg-[#EAF2FF] px-3 py-1 text-xs font-semibold text-[#2F6FED]">
                STEP {step} OF 2
              </span>
            </div>

            {step === 1 ? (
              <div className="space-y-5">
                <div>
                  <label htmlFor="incidentType" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    What is happening?
                  </label>
                  <select
                    id="incidentType"
                    value={incidentType}
                    onChange={(e) => setIncidentType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  >
                    <option>Power outage / Heating unavailable</option>
                    <option>Furnace / Boiler failure</option>
                    <option>Draft / Window damage during storm</option>
                  </select>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="currentTemp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Current indoor temperature (°C)
                    </label>
                    <input
                      id="currentTemp"
                      type="number"
                      step="0.1"
                      value={currentTempC}
                      onChange={(e) => setCurrentTempC(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="earlierTemp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Earlier reading (°C)
                    </label>
                    <input
                      id="earlierTemp"
                      type="number"
                      step="0.1"
                      value={earlierTempC}
                      onChange={(e) => setEarlierTempC(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold"
                      required
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="elapsed" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Time between readings (minutes)
                    </label>
                    <input
                      id="elapsed"
                      type="number"
                      min="1"
                      value={elapsedMinutes}
                      onChange={(e) => setElapsedMinutes(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="backupHeat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Backup heating
                    </label>
                    <select
                      id="backupHeat"
                      value={hasBackupHeat ? "available" : "unavailable"}
                      onChange={(e) => setHasBackupHeat(e.target.value === "available")}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    >
                      <option value="unavailable">Unavailable</option>
                      <option value="available">Available (space heater / stove)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    Home insulation (self-described — context only)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(["poor", "average", "good"] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setInsulation(lvl)}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase transition-colors ${
                          insulation === lvl
                            ? "bg-[#2F6FED] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    What support would help?
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: "welfare_check", label: "Welfare check" },
                        { id: "transport", label: "Transport" },
                        { id: "supplies", label: "Supplies" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRequestType(opt.id)}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase transition-colors ${
                          requestType === opt.id
                            ? "bg-[#F59E0B] text-[#0B1730]"
                            : "bg-[#EAF2FF] text-[#2F6FED] hover:bg-blue-100"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                  Share only information needed for assistance. Do not submit passwords, diagnoses, or unnecessary personal data.
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="rounded-xl bg-[#2F6FED] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Continue to Step 2 →
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="targetTemp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Your household planning threshold (°C)
                    </label>
                    <input
                      id="targetTemp"
                      type="number"
                      step="0.5"
                      value={targetTempC}
                      onChange={(e) => setTargetTempC(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Resident-selected planning target, not a medical threshold.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="outdoorTemp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Outdoor temperature baseline (°C)
                    </label>
                    <input
                      id="outdoorTemp"
                      type="number"
                      step="0.5"
                      value={outdoorTempC}
                      onChange={(e) => setOutdoorTempC(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="zone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Approximate neighborhood / zone
                  </label>
                  <input
                    id="zone"
                    type="text"
                    value={approximateZone}
                    onChange={(e) => setApproximateZone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Optional practical notes (no medical details)
                  </label>
                  <textarea
                    id="notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Need mobility-accessible pickup at side entrance"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={immediateDanger}
                    onChange={(e) => setImmediateDanger(e.target.checked)}
                    className="mt-1"
                  />
                  <span className="text-xs text-red-900">
                    <strong>Immediate danger check:</strong> Check this if someone is in immediate physical danger.
                    You will be directed to official emergency services (911 / 112) and flagged for urgent human review.
                  </span>
                </label>

                <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-1"
                    required
                  />
                  <span className="text-xs text-slate-700">
                    I consent to share these readings and approximate zone with an authorized community coordinator
                    for winter assistance planning. Records are retained only for outage coordination.
                  </span>
                </label>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    ← Back
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-[#F59E0B] px-6 py-2.5 text-sm font-semibold text-[#0B1730] hover:bg-amber-400 disabled:opacity-50"
                  >
                    {submitting ? "Submitting..." : "Submit request"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Sidebar Checklist */}
          <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-[#18263D]">Before you submit</h3>
              <p className="text-xs text-slate-500 mt-1">
                We use your inputs to estimate a temperature trend and help a human coordinator review your case.
              </p>
            </div>

            <ul className="space-y-3 text-xs text-slate-700">
              {[
                "Model output is approximate",
                "Low confidence triggers verification",
                "No automatic dispatch",
                "Not a replacement for emergency services",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#16A6A1] shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            {immediateDanger && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-900 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <span>Call official emergency services (911 / 112) immediately if you are in danger.</span>
              </div>
            )}
          </aside>
        </form>
      </div>
    </AppShell>
  );
}
