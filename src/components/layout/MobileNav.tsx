"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  Users,
  Menu,
  Plus,
} from "lucide-react";

interface MobileNavProps {
  onOpenSidebar: () => void;
}

export default function MobileNav({ onOpenSidebar }: MobileNavProps) {
  const pathname = usePathname();

  const links = [
    { title: "Home", href: "/dashboard", icon: LayoutDashboard },
    { title: "Products", href: "/products", icon: Package },
    { title: "Billing", href: "/sales/new", icon: Plus, isPrimary: true },
    { title: "Customers", href: "/customers", icon: Users },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white px-2 py-1.5 lg:hidden no-print">
      <div className="flex items-center justify-around">
        {links.map((link) => {
          const isActive = pathname === link.href;

          if (link.isPrimary) {
            return (
              <Link
                key={link.title}
                href={link.href}
                className="flex flex-col items-center justify-center rounded-lg bg-[#2563eb] px-3 py-1.5 text-white hover:bg-[#1d4ed8] transition-colors"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span className="text-[10px] font-bold mt-0.5 leading-none">
                  {link.title}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={link.title}
              href={link.href}
              className={`flex flex-col items-center justify-center py-1 px-2 text-[10px] font-medium transition-colors ${
                isActive ? "text-[#2563eb] font-bold" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <link.icon className={`h-4 w-4 ${isActive ? "text-[#2563eb]" : "text-slate-500"}`} />
              <span className="mt-0.5 leading-none">{link.title}</span>
            </Link>
          );
        })}

        <button
          onClick={onOpenSidebar}
          className="flex flex-col items-center justify-center py-1 px-2 text-[10px] font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <Menu className="h-4 w-4" />
          <span className="mt-0.5 leading-none">More</span>
        </button>
      </div>
    </div>
  );
}
