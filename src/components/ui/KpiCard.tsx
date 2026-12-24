import React from "react";
import { LucideIcon } from "lucide-react";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: string;
    isPositive: boolean;
  };
  color?: "orange" | "blue" | "emerald" | "amber" | "rose" | "purple";
  onClick?: () => void;
}

export default function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  color = "orange",
  onClick,
}: KpiCardProps) {
  const colorMap = {
    orange: {
      bg: "bg-blue-50",
      text: "text-blue-600",
      border: "border-blue-100",
      iconBg: "bg-blue-600",
    },
    blue: {
      bg: "bg-blue-50",
      text: "text-blue-600",
      border: "border-blue-100",
      iconBg: "bg-blue-600",
    },
    emerald: {
      bg: "bg-emerald-50",
      text: "text-emerald-600",
      border: "border-emerald-100",
      iconBg: "bg-emerald-600",
    },
    amber: {
      bg: "bg-amber-50",
      text: "text-amber-600",
      border: "border-amber-100",
      iconBg: "bg-amber-600",
    },
    rose: {
      bg: "bg-rose-50",
      text: "text-rose-600",
      border: "border-rose-100",
      iconBg: "bg-rose-600",
    },
    purple: {
      bg: "bg-purple-50",
      text: "text-purple-600",
      border: "border-purple-100",
      iconBg: "bg-purple-600",
    },
  };

  const scheme = colorMap[color] || colorMap.orange;

  return (
    <div
      onClick={onClick}
      className={`rounded-xl border border-slate-200 bg-white p-4 transition-colors ${
        onClick ? "cursor-pointer hover:border-[#2563eb]/60" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
            {title}
          </p>
          <h3 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 tabular-nums break-words">
            {value}
          </h3>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500 leading-snug">{subtitle}</p>
          )}
        </div>

        <div className={`rounded-lg p-2.5 border ${scheme.bg} ${scheme.text} ${scheme.border} shrink-0`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>

      {trend && (
        <div className="mt-3 flex items-center gap-1.5 text-xs">
          <span
            className={`font-semibold ${
              trend.isPositive ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {trend.isPositive ? "↑" : "↓"} {trend.value}
          </span>
          <span className="text-slate-400">vs yesterday</span>
        </div>
      )}
    </div>
  );
}
