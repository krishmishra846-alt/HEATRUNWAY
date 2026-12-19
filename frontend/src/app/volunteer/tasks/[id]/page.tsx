"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { VolunteerTask } from "@/lib/types";

function VolunteerTaskDetailInner() {
  const params = useParams<{ id: string }>();
  const [task, setTask] = useState<VolunteerTask | null>(null);

  useEffect(() => {
    apiFetch<{ items: VolunteerTask[] }>("/api/v1/volunteer/tasks", {}, "demo-volunteer").then((res) => {
      const found = res.items.find((t) => t.id === params.id) || null;
      setTask(found);
    });
  }, [params.id]);

  return (
    <AppShell role="volunteer">
      <div className="space-y-6">
        <Link href="/volunteer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F6FED] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to task centre
        </Link>

        {!task ? (
          <div className="rounded-2xl bg-white p-8 text-sm text-slate-500">Task not found or unauthorized.</div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 max-w-2xl">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold text-[#18263D]">{task.reference_code}</h1>
              <StatusBadge value={task.status} />
            </div>
            <p className="text-sm text-slate-600">{task.instructions}</p>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-slate-500 block">Approximate zone</span>
                <strong>{task.approximate_zone}</strong>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-slate-500 block">Destination centre</span>
                <strong>{task.destination_centre}</strong>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function VolunteerTaskDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading task...</div>}>
      <VolunteerTaskDetailInner />
    </Suspense>
  );
}
