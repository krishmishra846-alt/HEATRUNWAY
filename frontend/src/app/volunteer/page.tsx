"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { SyntheticMap } from "@/components/SyntheticMap";
import { apiFetch } from "@/lib/api";
import { VolunteerTask } from "@/lib/types";

interface VolunteerTasksResponse {
  volunteer: {
    id: string;
    code_name: string;
    availability: "available" | "busy" | "offline";
    skills: string[];
  } | null;
  items: VolunteerTask[];
}

export default function VolunteerDashboardPage() {
  const [data, setData] = useState<VolunteerTasksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = async () => {
    try {
      const res = await apiFetch<VolunteerTasksResponse>("/api/v1/volunteer/tasks", {}, "demo-volunteer");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => void loadTasks());
  }, []);

  const toggleAvailability = async (availability: "available" | "busy" | "offline") => {
    try {
      await apiFetch(
        "/api/v1/volunteer/availability",
        { method: "PATCH", body: JSON.stringify({ availability }) },
        "demo-volunteer"
      );
      loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update availability");
    }
  };

  const handleAction = async (taskId: string, endpoint: string, body?: Record<string, unknown>) => {
    setError(null);
    try {
      await apiFetch(
        `/api/v1/assignments/${taskId}/${endpoint}`,
        {
          method: "POST",
          body: body ? JSON.stringify(body) : JSON.stringify({}),
        },
        "demo-volunteer"
      );
      loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  const activeTask = data?.items?.find((t) =>
    ["pending_acceptance", "accepted", "en_route", "arrived"].includes(t.status)
  );
  const pastTasks = data?.items?.filter((t) => t.id !== activeTask?.id) || [];

  return (
    <AppShell role="volunteer">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#18263D]">Volunteer task centre</h1>
            <p className="text-sm text-slate-500">
              Your assigned tasks and safe completion workflow.
            </p>
          </div>
          {data?.volunteer && (
            <div className="flex items-center gap-2">
              <select
                value={data.volunteer.availability}
                onChange={(e) => toggleAvailability(e.target.value as "available" | "busy" | "offline")}
                aria-label="Volunteer availability"
                className="rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800"
              >
                <option value="available">AVAILABLE FOR TASKS</option>
                <option value="busy">BUSY</option>
                <option value="offline">OFFLINE</option>
              </select>
            </div>
          )}
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>}

        {loading ? (
          <div className="rounded-2xl bg-white p-8 text-sm text-slate-500">Loading tasks...</div>
        ) : activeTask ? (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-500">Current assignment</span>
                  <h2 className="text-xl font-bold text-[#18263D] capitalize mt-0.5">
                    {activeTask.request_type.replace(/_/g, " ")} assistance
                  </h2>
                  <p className="text-xs text-slate-500">
                    Task reference {activeTask.reference_code} · Assigned{" "}
                    {new Date(activeTask.assigned_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
                <StatusBadge value={activeTask.status} />
              </div>

              <SyntheticMap compact />

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#18263D]">Assignment checklist</h3>
                <ol className="space-y-2 text-xs text-slate-600">
                  <li>1. Review instructions — {activeTask.instructions}</li>
                  <li>2. Mark en route — Only after you are ready to travel.</li>
                  <li>3. Record arrival — Do not expose resident details.</li>
                  <li>4. Confirm outcome — Report completion or an unsuccessful attempt.</li>
                </ol>
              </div>
            </section>

            <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <h2 className="text-base font-bold text-[#18263D]">Task details</h2>
              <div className="space-y-3 text-xs border-b border-slate-100 pb-4">
                <div>
                  <span className="text-slate-500 block">Destination / Zone</span>
                  <strong className="text-sm text-[#18263D]">
                    {activeTask.destination_centre} ({activeTask.approximate_zone})
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Estimated response</span>
                  <strong className="text-sm text-[#18263D]">
                    {activeTask.estimated_response_min != null
                      ? `~${Math.round(activeTask.estimated_response_min)} min (approx.)`
                      : "Not estimated"}
                  </strong>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-bold text-[#18263D]">Update task status</p>
                {activeTask.status === "pending_acceptance" && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleAction(activeTask.id, "accept")}
                      className="rounded-xl bg-[#2F6FED] px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Accept task
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction(activeTask.id, "decline", { reason: "Unavailable" })}
                      className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Decline
                    </button>
                  </div>
                )}

                {activeTask.status === "accepted" && (
                  <button
                    type="button"
                    onClick={() => handleAction(activeTask.id, "status", { status: "en_route" })}
                    className="w-full rounded-xl bg-[#2F6FED] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Mark en route
                  </button>
                )}

                {activeTask.status === "en_route" && (
                  <button
                    type="button"
                    onClick={() => handleAction(activeTask.id, "status", { status: "arrived" })}
                    className="w-full rounded-xl bg-[#2F6FED] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Mark arrived
                  </button>
                )}

                {activeTask.status === "arrived" && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleAction(activeTask.id, "status", {
                          status: "delivered",
                          notes: "Assistance delivered safely.",
                        })
                      }
                      className="w-full rounded-xl bg-[#16A6A1] px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
                    >
                      Confirm delivered / assisted
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleAction(activeTask.id, "status", {
                          status: "unsuccessful",
                          notes: "No response at door; returned to coordinator review.",
                        })
                      }
                      className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      Report unsuccessful attempt
                    </button>
                  </div>
                )}

                <Link
                  href={`/volunteer/tasks/${activeTask.id}`}
                  className="block text-center text-xs font-semibold text-[#2F6FED] hover:underline pt-1"
                >
                  Open dedicated task view →
                </Link>
              </div>

              <p className="text-[11px] text-slate-500">
                If the situation appears life-threatening, contact official emergency services immediately.
              </p>
            </aside>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2">
            <p className="text-base font-semibold text-[#18263D]">No active assignment right now</p>
            <p className="text-xs text-slate-500">
              When a human coordinator assigns a request to you, it will appear here for your acceptance.
            </p>
          </div>
        )}

        {pastTasks.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#18263D]">Task history</h2>
            <div className="divide-y divide-slate-100 text-xs">
              {pastTasks.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between">
                  <span>
                    <strong>{t.reference_code}</strong> · {t.request_type.replace(/_/g, " ")} ({t.approximate_zone})
                  </span>
                  <StatusBadge value={t.status} />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
