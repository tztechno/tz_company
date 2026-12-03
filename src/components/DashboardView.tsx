"use client";

import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { initializeSampleData, storage } from "@/lib/storage";
import type { Expense, Sale } from "@/types/company";

const EMPTY_SALES: Sale[] = [];
const EMPTY_EXPENSES: Expense[] = [];
const EMPTY_MONTHS: string[] = [];

let cachedSales: Sale[] = EMPTY_SALES;
let cachedExpenses: Expense[] = EMPTY_EXPENSES;
let cachedRecentMonths: string[] = EMPTY_MONTHS;
let hasLoaded = false;
const storeListeners = new Set<() => void>();

function subscribeStore(listener: () => void) {
  storeListeners.add(listener);
  return () => storeListeners.delete(listener);
}

function notifyStore() {
  storeListeners.forEach((listener) => listener());
}

function buildRecentMonths(count: number): string[] {
  const now = new Date();
  const months: string[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    months.push(`${y}-${m}`);
  }
  return months;
}

function loadStoreFromStorage() {
  initializeSampleData();
  cachedSales = storage.getSales();
  cachedExpenses = storage.getExpenses();
  if (cachedRecentMonths.length === 0) {
    cachedRecentMonths = buildRecentMonths(6);
  }
  hasLoaded = true;
  notifyStore();
}

function formatCurrency(amount: number): string {
  const prefix = amount < 0 ? "-¥" : "¥";
  return `${prefix}${Math.abs(amount).toLocaleString("ja-JP")}`;
}

function formatMonthShort(monthKey: string): string {
  const [y, m] = monthKey.split("-");
  return `${y}/${Number(m)}月`;
}

function formatMonthLong(monthKey: string): string {
  const [y, m] = monthKey.split("-");
  return `${y}年${Number(m)}月`;
}

interface MonthlyPoint {
  monthKey: string;
  label: string;
  sales: number;
  expenses: number;
  profit: number;
}

export function DashboardView() {
  const sales = useSyncExternalStore(
    subscribeStore,
    () => cachedSales,
    () => EMPTY_SALES
  );
  const expenses = useSyncExternalStore(
    subscribeStore,
    () => cachedExpenses,
    () => EMPTY_EXPENSES
  );
  const recentMonths = useSyncExternalStore(
    subscribeStore,
    () => cachedRecentMonths,
    () => EMPTY_MONTHS
  );
  const loaded = useSyncExternalStore(
    subscribeStore,
    () => hasLoaded,
    () => false
  );

  useEffect(() => {
    loadStoreFromStorage();
  }, []);

  const currentMonthKey = recentMonths[recentMonths.length - 1] ?? "";

  const currentMonthSummary = useMemo(() => {
    if (!currentMonthKey) {
      return { salesTotal: 0, expensesTotal: 0, profit: 0 };
    }
    const salesTotal = sales
      .filter((s) => s.date.startsWith(currentMonthKey))
      .reduce((sum, s) => sum + s.amount, 0);
    const expensesTotal = expenses
      .filter((e) => e.date.startsWith(currentMonthKey))
      .reduce((sum, e) => sum + e.amount, 0);
    return {
      salesTotal,
      expensesTotal,
      profit: salesTotal - expensesTotal,
    };
  }, [sales, expenses, currentMonthKey]);

  const unpaidSummary = useMemo(() => {
    const unpaid = sales.filter((s) => s.status === "billed");
    return {
      count: unpaid.length,
      total: unpaid.reduce((sum, s) => sum + s.amount, 0),
    };
  }, [sales]);

  const monthlySeries: MonthlyPoint[] = useMemo(() => {
    return recentMonths.map((monthKey) => {
      const monthSales = sales
        .filter((s) => s.date.startsWith(monthKey))
        .reduce((sum, s) => sum + s.amount, 0);
      const monthExpenses = expenses
        .filter((e) => e.date.startsWith(monthKey))
        .reduce((sum, e) => sum + e.amount, 0);
      return {
        monthKey,
        label: formatMonthShort(monthKey),
        sales: monthSales,
        expenses: monthExpenses,
        profit: monthSales - monthExpenses,
      };
    });
  }, [recentMonths, sales, expenses]);

  // SVG chart geometry
  const chartWidth = 720;
  const chartHeight = 280;
  const padLeft = 72;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 36;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;

  const { yMin, yMax } = useMemo(() => {
    let minVal = 0;
    let maxVal = 0;
    monthlySeries.forEach((p) => {
      minVal = Math.min(minVal, p.sales, p.expenses, p.profit);
      maxVal = Math.max(maxVal, p.sales, p.expenses, p.profit);
    });
    if (maxVal === minVal) {
      return { yMin: 0, yMax: 100000 };
    }
    const paddedMax = maxVal > 0 ? Math.ceil(maxVal * 1.1) : 0;
    const paddedMin = minVal < 0 ? Math.floor(minVal * 1.1) : 0;
    return { yMin: paddedMin, yMax: paddedMax };
  }, [monthlySeries]);

  function valueToY(val: number): number {
    const range = yMax - yMin || 1;
    const ratio = (val - yMin) / range;
    return padTop + plotHeight * (1 - ratio);
  }

  const yZero = valueToY(0);
  const yTicks = [yMin, Math.round((yMin + yMax) / 2), yMax];

  const profitPolylinePoints = useMemo(() => {
    if (monthlySeries.length === 0) return "";
    const slotWidth = plotWidth / monthlySeries.length;
    return monthlySeries
      .map((p, idx) => {
        const cx = padLeft + slotWidth * idx + slotWidth / 2;
        const range = yMax - yMin || 1;
        const cy = padTop + plotHeight * (1 - (p.profit - yMin) / range);
        return `${cx},${cy}`;
      })
      .join(" ");
  }, [monthlySeries, plotWidth, plotHeight, yMin, yMax]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ダッシュボード</h1>
        <p className="text-sm text-slate-500 mt-1">
          {currentMonthKey
            ? `${formatMonthLong(currentMonthKey)}の経営状況と直近6か月の推移`
            : "今月の経営状況"}
        </p>
      </div>

      {/* Unpaid sales warning */}
      {loaded && unpaidSummary.count > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <div>
            <span className="font-bold">未入金警告：</span>
            請求済・未入金の売上が{" "}
            <span className="font-bold">{unpaidSummary.count} 件</span>（合計{" "}
            <span className="font-bold">{formatCurrency(unpaidSummary.total)}</span>）あります。
          </div>
          <Link
            href="/sales"
            className="rounded-md border border-amber-400 bg-white px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
          >
            売上一覧を確認
          </Link>
        </div>
      )}

      {/* Current month KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">今月の売上合計（税込）</div>
          <div className="mt-2 text-2xl font-bold text-blue-600">
            {loaded ? formatCurrency(currentMonthSummary.salesTotal) : "---"}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">今月の経費合計</div>
          <div className="mt-2 text-2xl font-bold text-rose-600">
            {loaded ? formatCurrency(currentMonthSummary.expensesTotal) : "---"}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">今月の利益（売上−経費）</div>
          <div
            className={`mt-2 text-2xl font-bold ${
              !loaded
                ? "text-slate-900"
                : currentMonthSummary.profit < 0
                ? "text-red-600"
                : "text-emerald-600"
            }`}
          >
            {loaded ? formatCurrency(currentMonthSummary.profit) : "---"}
          </div>
        </div>
      </div>

      {/* 6-month Bar + Line Chart */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-bold text-slate-900">
            直近6か月の売上・経費・利益推移
          </h2>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm bg-blue-500" />
              売上
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm bg-rose-400" />
              経費
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-emerald-600" />
              利益
            </span>
          </div>
        </div>

        {!loaded ? (
          <div className="py-12 text-center text-sm text-slate-500">読み込み中...</div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full min-w-[540px] h-auto"
              role="img"
              aria-label="直近6か月の売上・経費・利益の棒グラフと折れ線グラフ"
            >
              {/* Horizontal gridlines & Y labels */}
              {yTicks.map((tick, idx) => {
                const y = valueToY(tick);
                return (
                  <g key={`tick-${idx}`}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      stroke={tick === 0 ? "#94a3b8" : "#e2e8f0"}
                      strokeWidth={tick === 0 ? 1.2 : 1}
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#64748b"
                    >
                      {formatCurrency(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Bars per month */}
              {monthlySeries.map((point, idx) => {
                const slotWidth = plotWidth / monthlySeries.length;
                const centerX = padLeft + slotWidth * idx + slotWidth / 2;
                const barWidth = Math.min(26, slotWidth * 0.28);
                const gap = 4;

                const salesY = valueToY(point.sales);
                const salesHeight = Math.max(0, yZero - salesY);

                const expensesY = valueToY(point.expenses);
                const expensesHeight = Math.max(0, yZero - expensesY);

                return (
                  <g key={point.monthKey}>
                    <rect
                      x={centerX - barWidth - gap / 2}
                      y={salesY}
                      width={barWidth}
                      height={salesHeight}
                      rx={2}
                      fill="#3b82f6"
                    >
                      <title>{`${point.label} 売上: ${formatCurrency(point.sales)}`}</title>
                    </rect>
                    <rect
                      x={centerX + gap / 2}
                      y={expensesY}
                      width={barWidth}
                      height={expensesHeight}
                      rx={2}
                      fill="#fb7185"
                    >
                      <title>{`${point.label} 経費: ${formatCurrency(point.expenses)}`}</title>
                    </rect>
                    <text
                      x={centerX}
                      y={chartHeight - 10}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#475569"
                    >
                      {point.label}
                    </text>
                  </g>
                );
              })}

              {/* Profit line */}
              {monthlySeries.length > 0 && (
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  points={profitPolylinePoints}
                />
              )}

              {/* Profit points */}
              {monthlySeries.map((point, idx) => {
                const slotWidth = plotWidth / monthlySeries.length;
                const cx = padLeft + slotWidth * idx + slotWidth / 2;
                const cy = valueToY(point.profit);
                return (
                  <circle
                    key={`dot-${point.monthKey}`}
                    cx={cx}
                    cy={cy}
                    r={4}
                    fill="#059669"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  >
                    <title>{`${point.label} 利益: ${formatCurrency(point.profit)}`}</title>
                  </circle>
                );
              })}
            </svg>
          </div>
        )}

        {/* Monthly numeric summary table */}
        {loaded && (
          <div className="overflow-x-auto border-t border-slate-100 pt-4">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-slate-600">月</th>
                  <th className="px-3 py-2 text-right font-medium text-slate-600">売上</th>
                  <th className="px-3 py-2 text-right font-medium text-slate-600">経費</th>
                  <th className="px-3 py-2 text-right font-medium text-slate-600">利益</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlySeries.map((p) => (
                  <tr key={`row-${p.monthKey}`}>
                    <td className="px-3 py-2 text-slate-700 font-medium">{p.label}</td>
                    <td className="px-3 py-2 text-right text-slate-900">
                      {formatCurrency(p.sales)}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-900">
                      {formatCurrency(p.expenses)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-medium ${
                        p.profit < 0 ? "text-red-600" : "text-emerald-700"
                      }`}
                    >
                      {formatCurrency(p.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
