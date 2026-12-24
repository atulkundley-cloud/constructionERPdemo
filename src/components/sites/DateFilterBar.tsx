"use client";

import React from "react";
import { Calendar } from "lucide-react";

export type DatePreset = "all" | "today" | "week" | "month" | "fy" | "custom";

interface DateFilterBarProps {
  preset: DatePreset;
  startDate: string;
  endDate: string;
  onPresetChange: (preset: DatePreset) => void;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
}

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: "all", label: "All Time" },
  { id: "today", label: "Today" },
  { id: "week", label: "This Week" },
  { id: "month", label: "This Month" },
  { id: "fy", label: "Financial Year" },
  { id: "custom", label: "Custom Range" },
];

export default function DateFilterBar({
  preset,
  startDate,
  endDate,
  onPresetChange,
  onStartDateChange,
  onEndDateChange,
}: DateFilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs no-print">
      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 px-1.5">
        <Calendar className="h-3.5 w-3.5 text-[#2563eb]" />
        <span>Period:</span>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onPresetChange(p.id)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              preset === p.id
                ? "bg-[#0f172a] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {preset === "custom" && (
        <div className="flex flex-wrap items-center gap-2 pl-2 border-l border-slate-200">
          <input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 px-2 text-xs text-slate-700 focus:border-[#2563eb] focus:outline-hidden"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 px-2 text-xs text-slate-700 focus:border-[#2563eb] focus:outline-hidden"
          />
        </div>
      )}
    </div>
  );
}
