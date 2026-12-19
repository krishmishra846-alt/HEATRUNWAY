"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Flame, ShieldCheck } from "lucide-react";
import { SyntheticMap } from "@/components/SyntheticMap";
import { apiFetch } from "@/lib/api";
import { WarmingCentre } from "@/lib/types";

export default function LandingPage() {
  const [centres, setCentres] = useState<WarmingCentre[]>([]);

  useEffect(() => {
    apiFetch<{ items: WarmingCentre[] }>("/api/v1/centres")
      .then((res) => setCentres(res.items))
      .catch(() => setCentres([]));
  }, []);

  return (
    <div className="min-h-screen bg-[#0B1730] text-white flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B1730]">
              <Flame className="h-4 w-4" />
            </span>
            <span className="text-lg">
              Heat<span className="text-[#F59E0B]">Runway</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm text-slate-300">
            <Link href="#workflow" className="hover:text-white transition-colors">
              Product
            </Link>
            <Link href="/how-it-works" className="hover:text-white transition-colors">
              How it works
            </Link>
            <Link href="/resident/centres" className="hover:text-white transition-colors">
              Warming centres
            </Link>
          </nav>

          <Link
            href="/sign-in"
            className="rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold tracking-wider uppercase hover:bg-white/10 transition-colors"
          >
            Sign in
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-16 space-y-12">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <span className="inline-flex items-center rounded-full bg-[#132746] border border-blue-400/30 px-3.5 py-1 text-xs font-semibold tracking-wider text-blue-200 uppercase">
              Winter Emergency Preparedness
            </span>

            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              Know when warmth will run out.{" "}
              <span className="text-[#F59E0B]">Get help before it does.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
              Estimate indoor cooling during winter power outages and coordinate preventive
              community assistance using Intervention Slack — never opaque black-box scoring.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/sign-in"
                className="inline-flex items-center gap-2 rounded-xl bg-[#F59E0B] px-6 py-3 text-sm font-semibold text-[#0B1730] hover:bg-amber-400 transition-colors"
              >
                Explore the demo <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                How it works
              </Link>
            </div>
          </div>

          {/* Right Preview Card */}
          <div className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#132746]/90 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider text-blue-200 uppercase">
                HeatRunway Operations
              </span>
              <span className="inline-flex items-center rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                SYNTHETIC DEMO
              </span>
            </div>

            <div className="grid sm:grid-cols-12 gap-4 items-stretch">
              <div className="sm:col-span-7">
                <SyntheticMap centres={centres} compact />
              </div>

              <div className="sm:col-span-5 flex flex-col justify-between gap-2.5">
                <div className="rounded-xl bg-[#0B1730]/80 border border-white/10 p-3 flex items-center justify-between">
                  <div>
                    <p className="text-base font-bold">45–90m</p>
                    <p className="text-[11px] text-slate-400">Priority review</p>
                  </div>
                  <span className="rounded-md bg-red-500/20 border border-red-400/30 px-2 py-0.5 text-[10px] font-bold text-red-300">
                    HIGH
                  </span>
                </div>

                <div className="rounded-xl bg-[#0B1730]/80 border border-white/10 p-3 flex items-center justify-between">
                  <div>
                    <p className="text-base font-bold">2.5h</p>
                    <p className="text-[11px] text-slate-400">Check-in soon</p>
                  </div>
                  <span className="rounded-md bg-amber-500/20 border border-amber-400/30 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    WATCH
                  </span>
                </div>

                <div className="rounded-xl bg-[#0B1730]/80 border border-white/10 p-3 flex items-center justify-between">
                  <div>
                    <p className="text-base font-bold">6.5h</p>
                    <p className="text-[11px] text-slate-400">Monitoring</p>
                  </div>
                  <span className="rounded-md bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    STABLE
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3-Step Coordinated Workflow */}
        <section id="workflow" className="space-y-4">
          <h2 className="text-lg font-semibold text-white">One coordinated workflow</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              {
                step: "1",
                title: "Estimate warmth runway",
                desc: "Understand the indoor cooling trend using a transparent first-order thermal model.",
              },
              {
                step: "2",
                title: "Prioritize intervention",
                desc: "Consider lower-bound runway minus estimated response time, not report arrival order.",
              },
              {
                step: "3",
                title: "Coordinate assistance",
                desc: "Human coordinators assign verified volunteers or warming centres and confirm outcomes.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-white/10 bg-[#132746]/70 p-5 flex items-start gap-4"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2F6FED]/20 border border-[#2F6FED]/40 text-sm font-bold text-blue-300">
                  {item.step}
                </span>
                <div>
                  <h3 className="font-semibold text-white">{item.title}</h3>
                  <p className="text-sm text-slate-300 mt-1">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-5 px-4 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-amber-400" />
            Prototype for community preparedness — not a substitute for emergency services.
          </span>
          <span>All demo households, readings, and incidents are synthetic.</span>
        </div>
      </footer>
    </div>
  );
}
