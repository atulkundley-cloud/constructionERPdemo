"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import {
  HardHat,
  MapPin,
  PlusCircle,
  Send,
  BookOpen,
  Wallet,
  RotateCcw,
  ArrowLeftRight,
  ClipboardCheck,
} from "lucide-react";

export default function SiteSubNav() {
  const pathname = usePathname();
  const { hasAccess } = useAuth();

  const items = [
    { label: "Site Dashboard", href: "/sites/dashboard", icon: HardHat, show: hasAccess("sites", "view") },
    { label: "All Sites", href: "/sites", icon: MapPin, show: hasAccess("sites", "view") },
    { label: "Create Site", href: "/sites/new", icon: PlusCircle, show: hasAccess("sites", "create") },
    { label: "Material Dispatch", href: "/sites/dispatch", icon: Send, show: hasAccess("site_dispatch", "view") },
    { label: "Material Ledger", href: "/sites/ledger", icon: BookOpen, show: hasAccess("site_dispatch", "view") },
    { label: "Payment Collection", href: "/sites/payments", icon: Wallet, show: hasAccess("site_payments", "view") },
    { label: "Material Returns", href: "/sites/returns", icon: RotateCcw, show: hasAccess("site_dispatch", "view") },
    { label: "Site Transfers", href: "/sites/transfers", icon: ArrowLeftRight, show: hasAccess("site_dispatch", "view") },
    { label: "Site Reports", href: "/sites/reports", icon: ClipboardCheck, show: hasAccess("site_reports", "view") },
  ].filter((i) => i.show);

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-200 no-print">
      {items.map((item) => {
        const Icon = item.icon;
        const active =
          item.href === "/sites"
            ? pathname === "/sites"
            : pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
              active
                ? "bg-[#2563eb] text-white shadow-xs"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
