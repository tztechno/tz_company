"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { initializeSampleData, storage } from "@/lib/storage";
import type { Customer, Sale, SaleStatus } from "@/types/company";

const EMPTY_SALES: Sale[] = [];
const EMPTY_CUSTOMERS: Customer[] = [];

let cachedSales: Sale[] = EMPTY_SALES;
let cachedCustomers: Customer[] = EMPTY_CUSTOMERS;
let cachedToday = "";
let hasLoaded = false;
const storeListeners = new Set<() => void>();

function subscribeStore(listener: () => void) {
  storeListeners.add(listener);
  return () => storeListeners.delete(listener);
}

function notifyStore() {
  storeListeners.forEach((listener) => listener());
}

function todayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function loadStoreFromStorage() {
  initializeSampleData();
  cachedSales = storage.getSales();
  cachedCustomers = storage.getCustomers();
  cachedToday = todayString();
  hasLoaded = true;
  notifyStore();
}

function saveSalesToStore(updated: Sale[]) {
  storage.setSales(updated);
  cachedSales = updated;
  notifyStore();
}

const STATUS_LABELS: Record<SaleStatus, string> = {
  unbilled: "請求前",
  billed: "請求済",
  paid: "入金済",
};

const STATUS_STYLES: Record<SaleStatus, string> = {
  unbilled: "bg-slate-100 text-slate-700",
  billed: "bg-amber-100 text-amber-800",
  paid: "bg-emerald-100 text-emerald-800",
};

function parseYmdUtc(ymd: string): number | null {
  const parts = ymd.split("-");
  if (parts.length !== 3) return null;
  const [y, m, d] = parts.map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  return Date.UTC(y, m - 1, d);
}

function getElapsedDays(billedDate: string | undefined, today: string): number | null {
  if (!billedDate || !today) return null;
  const billedMs = parseYmdUtc(billedDate);
  const todayMs = parseYmdUtc(today);
  if (billedMs === null || todayMs === null) return null;
  return Math.floor((todayMs - billedMs) / 86400000);
}

function isSaleOverdue(sale: Sale, today: string): boolean {
  if ((sale.status ?? "unbilled") !== "billed") return false;
  const referenceDate = sale.billedDate ?? sale.date;
  const elapsed = getElapsedDays(referenceDate, today);
  return elapsed !== null && elapsed > 30;
}

function formatCurrency(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

type FilterMode = "all" | "unbilled" | "billed" | "overdue" | "paid";

export function InvoicesManager() {
  const sales = useSyncExternalStore(
    subscribeStore,
    () => cachedSales,
    () => EMPTY_SALES
  );
  const customers = useSyncExternalStore(
    subscribeStore,
    () => cachedCustomers,
    () => EMPTY_CUSTOMERS
  );
  const today = useSyncExternalStore(
    subscribeStore,
    () => cachedToday,
    () => ""
  );
  const loaded = useSyncExternalStore(
    subscribeStore,
    () => hasLoaded,
    () => false
  );

  const [filter, setFilter] = useState<FilterMode>("all");

  useEffect(() => {
    loadStoreFromStorage();
  }, []);

  const customerMap = useMemo(() => {
    const map = new Map<string, Customer>();
    customers.forEach((c) => map.set(c.id, c));
    return map;
  }, [customers]);

  const summary = useMemo(() => {
    let unbilledCount = 0;
    let billedCount = 0;
    let overdueCount = 0;
    let overdueTotal = 0;
    let paidCount = 0;

    sales.forEach((s) => {
      const status: SaleStatus = s.status ?? "unbilled";
      if (status === "unbilled") unbilledCount++;
      else if (status === "billed") {
        billedCount++;
        if (isSaleOverdue(s, today)) {
          overdueCount++;
          overdueTotal += s.amount;
        }
      } else if (status === "paid") {
        paidCount++;
      }
    });

    return { unbilledCount, billedCount, overdueCount, overdueTotal, paidCount };
  }, [sales, today]);

  const filteredSales = useMemo(() => {
    const sorted = [...sales].sort((a, b) => b.date.localeCompare(a.date));
    if (filter === "all") return sorted;
    if (filter === "overdue") return sorted.filter((s) => isSaleOverdue(s, today));
    return sorted.filter((s) => (s.status ?? "unbilled") === filter);
  }, [sales, filter, today]);

  function resolveCustomerDisplay(sale: Sale): { name: string; deleted: boolean } {
    const active = customerMap.get(sale.customerId);
    if (active) return { name: active.name, deleted: false };
    return { name: sale.customerName || "削除済み顧客", deleted: true };
  }

  function handleMarkBilled(saleId: string) {
    const currentToday = today || todayString();
    const updated = sales.map((s) =>
      s.id === saleId
        ? {
            ...s,
            status: "billed" as const,
            billedDate: currentToday,
          }
        : s
    );
    saveSalesToStore(updated);
  }

  function handleMarkPaid(saleId: string) {
    const currentToday = today || todayString();
    const updated = sales.map((s) =>
      s.id === saleId
        ? {
            ...s,
            status: "paid" as const,
            billedDate: s.billedDate ?? currentToday,
            paidDate: currentToday,
          }
        : s
    );
    saveSalesToStore(updated);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">請求</h1>
        <p className="text-sm text-slate-500 mt-1">
          売上データをもとに請求ステータス（請求前 → 請求済 → 入金済）を管理します
        </p>
      </div>

      {/* Overdue alert */}
      {loaded && summary.overdueCount > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span className="font-bold">滞留アラート：</span>
          請求済のまま30日を超えた未入金が{" "}
          <span className="font-bold">{summary.overdueCount} 件</span>（合計{" "}
          <span className="font-bold">{formatCurrency(summary.overdueTotal)}</span>）あります。
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "all", label: `すべて (${sales.length})` },
            { key: "unbilled", label: `請求前 (${summary.unbilledCount})` },
            { key: "billed", label: `請求済 (${summary.billedCount})` },
            { key: "overdue", label: `滞留 (${summary.overdueCount})` },
            { key: "paid", label: `入金済 (${summary.paidCount})` },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-slate-900 text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Invoices table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-slate-600">売上日</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">顧客</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">内容</th>
              <th className="px-4 py-3 text-right font-medium text-slate-600">金額（税込）</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">請求日</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">ステータス</th>
              <th className="px-4 py-3 text-right font-medium text-slate-600">状態遷移</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!loaded ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  読み込み中...
                </td>
              </tr>
            ) : filteredSales.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  該当する請求データはありません
                </td>
              </tr>
            ) : (
              filteredSales.map((sale) => {
                const customer = resolveCustomerDisplay(sale);
                const status: SaleStatus = sale.status ?? "unbilled";
                const referenceDate = sale.billedDate ?? sale.date;
                const elapsed =
                  status === "billed" ? getElapsedDays(referenceDate, today) : null;
                const overdue = isSaleOverdue(sale, today);

                return (
                  <tr key={sale.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {sale.date}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {customer.name}
                      {customer.deleted && (
                        <span className="ml-2 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-xs font-normal text-slate-500">
                          削除済み
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700 min-w-[180px]">
                      {sale.description}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900 whitespace-nowrap">
                      {formatCurrency(sale.amount)}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {sale.billedDate || "-"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
                        >
                          {STATUS_LABELS[status]}
                        </span>
                        {overdue && (
                          <span className="text-xs font-bold text-red-600">
                            滞留（{elapsed}日経過）
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {status === "unbilled" && (
                        <button
                          type="button"
                          onClick={() => handleMarkBilled(sale.id)}
                          className="rounded-md bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700"
                        >
                          請求済にする
                        </button>
                      )}
                      {status === "billed" && (
                        <button
                          type="button"
                          onClick={() => handleMarkPaid(sale.id)}
                          className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          入金済にする
                        </button>
                      )}
                      {status === "paid" && (
                        <span className="text-xs text-slate-400">完了</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
