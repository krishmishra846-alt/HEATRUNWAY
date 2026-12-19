import React from "react";
import Link from "next/link";
import { ArrowLeft, AlertTriangle, Calculator, CheckCircle2, Clock, Users } from "lucide-react";

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#18263D]">
      <header className="bg-[#0B1730] text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-4">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-blue-200 hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Back to HeatRunway
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">How HeatRunway Works</h1>
          <p className="text-slate-300 max-w-2xl">
            An explainable indoor-cooling planning estimate paired with human-in-the-loop community coordination.
          </p>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <strong>Safety Boundary:</strong> Planning estimate only. Not a medical safety prediction or guarantee.
            HeatRunway is not an emergency-dispatch replacement. For life-threatening situations, call official emergency services immediately.
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#2F6FED] font-semibold">
              <Calculator className="h-5 w-5" />
              <h2>1. First-Order Thermal Model</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Given two time-ordered indoor temperature readings (T₁ earlier, T₂ latest), elapsed interval Δt,
              and an outdoor baseline T_out, HeatRunway computes the cooling decay constant:
            </p>
            <pre className="rounded-lg bg-slate-900 text-slate-100 p-3 text-xs overflow-x-auto">
{`k = -(1 / dt) * ln((T2 - Tout) / (T1 - Tout))
runway_min = -(1 / k) * ln((Ttarget - Tout) / (T2 - Tout))`}
            </pre>
            <p className="text-xs text-slate-500">
              If readings show warming, missing/stale outdoor data, or invalid ratios, the system returns
              <strong> INSUFFICIENT</strong> and requests human verification rather than inventing a number.
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#F59E0B] font-semibold">
              <Clock className="h-5 w-5" />
              <h2>2. Intervention Slack</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Instead of first-come-first-served queues, coordinators see <strong>Intervention Slack</strong>:
            </p>
            <div className="rounded-lg bg-[#EAF2FF] p-3 text-sm font-semibold text-[#18263D]">
              Intervention Slack = Lower-Bound Runway − Estimated Response Time
            </div>
            <p className="text-xs text-slate-500">
              Low-confidence estimates or missing response estimates are flagged for mandatory human review and can never lower a case&apos;s priority.
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#16A6A1] font-semibold">
              <Users className="h-5 w-5" />
              <h2>3. Human Review & Matching</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              A human coordinator reviews reason codes, checks available volunteers (by capability, verification,
              and workload) and verified warming centres, and manually confirms every assignment.
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center gap-2 text-emerald-600 font-semibold">
              <CheckCircle2 className="h-5 w-5" />
              <h2>4. Volunteer Delivery & Confirmation</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Volunteers see only minimum-necessary task details after accepting, update status (en route, arrived,
              delivered, or unsuccessful attempt), and the resident or coordinator confirms closure.
            </p>
          </section>
        </div>

        <div className="flex justify-center pt-2">
          <Link
            href="/sign-in"
            className="rounded-xl bg-[#2F6FED] px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            Try the Interactive Demo
          </Link>
        </div>
      </main>
    </div>
  );
}
