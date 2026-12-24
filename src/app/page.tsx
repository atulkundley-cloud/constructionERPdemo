"use client";

import React from "react";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import {
  Package,
  ShoppingCart,
  FileText,
  Users,
  Warehouse,
  BarChart3,
  Receipt,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Building2,
} from "lucide-react";

export default function IntroPage() {
  const featureList = [
    { title: "Inventory", subtitle: "Stock Tracking", icon: Package },
    { title: "Purchase", subtitle: "Goods Inward", icon: ShoppingCart },
    { title: "Sales & Billing", subtitle: "GST Invoices", icon: FileText },
    { title: "Customers", subtitle: "Ledger & Dues", icon: Users },
    { title: "Quotations", subtitle: "Fast Estimates", icon: Receipt },
    { title: "Godown / Yard", subtitle: "Multi-Location", icon: Warehouse },
    { title: "Reports & GST", subtitle: "Live Analytics", icon: BarChart3 },
    { title: "Easy to Use", subtitle: "Instant POS", icon: CheckCircle2 },
  ];

  return (
    <div className="relative min-h-screen bg-[#0f172a] text-white selection:bg-blue-500/30 selection:text-blue-200 flex flex-col justify-between overflow-x-hidden">
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/intro-banner.jpg"
          alt="Construction Material Supply Yard"
          className="h-full w-full object-cover object-center opacity-20"
        />
        <div className="absolute inset-0 bg-[#0f172a]/85" />
      </div>

      <header className="relative z-20 w-full px-5 py-3.5 md:px-10 lg:px-14 flex items-center justify-between gap-4 shrink-0 border-b border-slate-800 bg-[#0f172a]">
        <Link href="/" className="flex items-center gap-3 min-w-0">
          <div className="rounded-lg bg-white p-1 border border-slate-200 flex items-center justify-center shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={BRAND.logoUrl}
              alt={`${BRAND.name} Logo`}
              className="h-8 w-8 object-contain"
            />
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-bold tracking-tight text-white leading-tight truncate">
              {BRAND.name}
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-400 truncate">
              {BRAND.tagline}
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/login?manual=1"
            className="rounded-md border border-slate-700 bg-transparent px-3.5 sm:px-4 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500 hover:text-white transition-colors"
          >
            Login
          </Link>
          <Link
            href="/dashboard"
            className="rounded-md bg-[#2563eb] px-4 sm:px-5 py-1.5 text-xs font-semibold text-white hover:bg-[#1d4ed8] transition-colors flex items-center gap-1.5"
          >
            <span>Open Demo</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </nav>
      </header>

      <main className="relative z-20 flex-1 max-w-6xl mx-auto w-full px-5 md:px-10 lg:px-14 py-10 md:py-12 flex flex-col justify-center">
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 text-blue-400 text-xs font-semibold uppercase tracking-wider">
            <Building2 className="h-4 w-4 shrink-0" />
            <span>Universal Construction ERP Demo</span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug text-white">
              {BRAND.name} <span className="text-blue-400">ERP</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-300 font-normal max-w-2xl leading-relaxed">
              {BRAND.tagline}. Manage sites, inventory, purchases, sales, GST billing, and accounting in one clean platform.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 max-w-3xl">
            {featureList.map((item, index) => {
              const Icon = item.icon;
              return (
                <div
                  key={index}
                  className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-900/90 border border-slate-800 hover:border-blue-500/60 transition-colors"
                >
                  <Icon className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 text-left">
                    <span className="block text-xs font-semibold text-white truncate leading-snug">
                      {item.title}
                    </span>
                    <span className="block text-[11px] text-slate-400 truncate leading-snug mt-0.5">
                      {item.subtitle}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-md bg-[#2563eb] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1d4ed8] transition-colors"
            >
              <span>Launch Live Demo</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              href="/login?manual=1"
              className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:border-slate-500 hover:text-white transition-colors"
            >
              <span>Sign In</span>
            </Link>
          </div>
        </div>
      </main>

      <footer className="relative z-20 w-full border-t border-slate-800 bg-[#0f172a] py-3.5 px-5 md:px-10 lg:px-14 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 shrink-0 gap-2 sm:gap-0">
        <p className="font-medium">
          {BRAND.name} • {BRAND.tagline}
        </p>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
            <span>Role-Based Access</span>
          </span>
          <span>•</span>
          <span>Client-Customizable</span>
          <span>•</span>
          <span>PWA Ready</span>
        </div>
      </footer>
    </div>
  );
}
