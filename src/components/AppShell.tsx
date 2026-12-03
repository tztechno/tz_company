"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { initializeSampleData } from "@/lib/storage";

const NAV_ITEMS = [
  { href: "/", label: "ダッシュボード" },
  { href: "/customers", label: "顧客" },
  { href: "/sales", label: "売上" },
  { href: "/expenses", label: "経費" },
  { href: "/invoices", label: "請求" },
  { href: "/employees", label: "社員" },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    initializeSampleData();
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="h-14 border-b border-slate-200 bg-white px-6 flex items-center justify-between shrink-0">
        <Link href="/" className="text-lg font-bold tracking-tight text-slate-900">
          tz company
        </Link>
        <span className="text-xs text-slate-500">会社経営管理</span>
      </header>

      <div className="flex flex-1 min-h-0">
        <aside className="w-56 border-r border-slate-200 bg-white p-4 shrink-0">
          <nav aria-label="メインメニュー">
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-slate-900 text-white"
                          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
