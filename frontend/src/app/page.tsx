"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Flame, ShieldCheck } from "lucide-react";
import { Map3D } from "@/components/Map3D";
import { WinterScene3D } from "@/components/WinterScene3D";
import { apiFetch } from "@/lib/api";
import { WarmingCentre } from "@/lib/types";

const CHAPTERS = [
  {
    num: "01",
    title: "Estimate warmth runway",
    desc: "First-order thermal decay model computes an honest lower-to-upper cooling window with explicit confidence.",
  },
  {
    num: "02",
    title: "Intervention Slack",
    desc: "Lower-bound runway minus estimated response time surfaces households running out of margin first.",
  },
  {
    num: "03",
    title: "Human coordinator review",
    desc: "Every low-confidence or urgent case enters human review with transparent reason codes — never autonomous AI dispatch.",
  },
  {
    num: "04",
    title: "Verified community delivery",
    desc: "Matched volunteers accept minimum-necessary tasks and residents confirm safe arrival or warming-centre support.",
  },
];

export default function LandingPage() {
  const [centres, setCentres] = useState<WarmingCentre[]>([]);
  const [activeChapter, setActiveChapter] = useState(0);

  useEffect(() => {
    apiFetch<{ items: WarmingCentre[] }>("/api/v1/centres")
      .then((res) => setCentres(res.items))
      .catch(() => setCentres([]));
  }, []);

  return (
    <div className="min-h-screen bg-[#071124] text-white flex flex-col relative overflow-x-hidden">
      {/* Top Navbar */}
      <header className="border-b border-white/10 relative z-20 bg-[#071124]/80 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F59E0B] text-[#071124]">
              <Flame className="h-4 w-4" />
            </span>
            <span className="text-lg">
              Heat<span className="text-[#F59E0B]">Runway</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm text-slate-300">
            <Link href="#workflow" className="hover:text-white transition-colors">
              Workflow
            </Link>
            <Link href="/how-it-works" className="hover:text-white transition-colors">
              Thermal Model
            </Link>
            <Link href="/resident/centres" className="hover:text-white transition-colors">
              Warming centres
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/sign-in"
              className="rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold tracking-wider uppercase hover:bg-white/10 transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      {/* Spatial 3D Hero */}
      <section className="relative min-h-[620px] flex items-center">
        <WinterScene3D variant="hero" className="absolute inset-0 w-full h-full pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#071124]/40 via-transparent to-[#071124] pointer-events-none" />

        <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 py-12 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <span className="inline-flex items-center rounded-full bg-[#132746]/90 border border-cyan-400/30 px-3.5 py-1 text-xs font-semibold tracking-wider text-cyan-200 uppercase">
              Winter Emergency Preparedness
            </span>

            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.05]">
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
                className="inline-flex items-center gap-2 rounded-xl bg-[#F59E0B] px-6 py-3 text-sm font-semibold text-[#071124] hover:bg-amber-400 transition-colors shadow-lg shadow-amber-500/20"
              >
                Sign in or explore demo <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 backdrop-blur px-6 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                How it works
              </Link>
            </div>
          </motion.div>

          {/* Interactive 3D Map Preview */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0B1730]/85 backdrop-blur p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold tracking-wider text-cyan-200 uppercase">
                Live 3D Operations Preview
              </span>
              <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                SYNTHETIC DEMO
              </span>
            </div>
            <Map3D incidents={[]} centres={centres} />
          </motion.div>
        </div>
      </section>

      {/* Numbered Chapter Selector (Inspired by KAGE interactive reference video) */}
      <section id="workflow" className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-bold">One coordinated workflow</h2>
          <div className="flex items-center gap-2">
            {CHAPTERS.map((ch, idx) => (
              <button
                key={ch.num}
                type="button"
                onClick={() => setActiveChapter(idx)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeChapter === idx
                    ? "bg-[#F59E0B] text-[#071124]"
                    : "bg-[#132746] text-slate-300 hover:bg-[#1E3A5F]"
                }`}
              >
                {ch.num}
              </button>
            ))}
          </div>
        </div>

        <div className="grid md:grid-cols-4 gap-4">
          {CHAPTERS.map((ch, idx) => (
            <button
              key={ch.num}
              type="button"
              onClick={() => setActiveChapter(idx)}
              className={`text-left rounded-2xl border p-5 transition-all ${
                activeChapter === idx
                  ? "border-cyan-400/60 bg-[#132746] shadow-lg shadow-cyan-500/10"
                  : "border-white/10 bg-[#0B1730]/70 hover:border-white/25"
              }`}
            >
              <span className="text-xs font-bold text-[#F59E0B]">{ch.num}</span>
              <h3 className="font-semibold text-white mt-1">{ch.title}</h3>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{ch.desc}</p>
            </button>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/10 py-6 px-4 text-xs text-slate-400 mt-auto">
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
