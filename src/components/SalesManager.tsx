"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { buildSalesCsv, parseSalesCsv, type CsvImportError } from "@/lib/salesCsv";
import { initializeSampleData, storage } from "@/lib/storage";
import type { Customer, Sale, SaleStatus } from "@/types/company";

const EMPTY_SALES: Sale[] = [];
const EMPTY_CUSTOMERS: Customer[] = [];

let cachedSales: Sale[] = EMPTY_SALES;
let cachedCustomers: Customer[] = EMPTY_CUSTOMERS;
let cachedCurrentMonth = "";
let hasLoaded = false;
const storeListeners = new Set<() => void>();

function subscribeStore(listener: () => void) {
  storeListeners.add(listener);
  return () => storeListeners.delete(listener);
}

function notifyStore() {
  storeListeners.forEach((listener) => listener());
}

function loadStoreFromStorage() {
  initializeSampleData();
  cachedSales = storage.getSales();
  cachedCustomers = storage.getCustomers();
  if (!cachedCurrentMonth) {
    cachedCurrentMonth = getCurrentMonthKey();
  }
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

interface SaleFormState {
  date: string;
  customerId: string;
  description: string;
  amount: string;
  status: SaleStatus;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function todayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftMonth(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  return `${yStr}年${Number(mStr)}月`;
}

function formatCurrency(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

export function SalesManager() {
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
  const loaded = useSyncExternalStore(
    subscribeStore,
    () => hasLoaded,
    () => false
  );
  const defaultMonth = useSyncExternalStore(
    subscribeStore,
    () => cachedCurrentMonth,
    () => ""
  );

  const [selectedMonthOverride, setSelectedMonthOverride] = useState<string | null>(null);
  const selectedMonth = selectedMonthOverride ?? defaultMonth;

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [form, setForm] = useState<SaleFormState>({
    date: "",
    customerId: "",
    description: "",
    amount: "",
    status: "unbilled",
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState<Sale | null>(null);

  // CSV import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFeedback, setImportFeedback] = useState<{
    importedCount: number;
    errors: CsvImportError[];
  } | null>(null);

  useEffect(() => {
    loadStoreFromStorage();
  }, []);

  const customerMap = useMemo(() => {
    const map = new Map<string, Customer>();
    customers.forEach((c) => map.set(c.id, c));
    return map;
  }, [customers]);

  const monthlySales = useMemo(() => {
    if (!selectedMonth) return EMPTY_SALES;
    return sales
      .filter((s) => s.date.startsWith(selectedMonth))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [sales, selectedMonth]);

  const monthlyTotal = useMemo(() => {
    return monthlySales.reduce((sum, s) => sum + s.amount, 0);
  }, [monthlySales]);

  function resolveCustomerDisplay(sale: Sale): { name: string; deleted: boolean } {
    const active = customerMap.get(sale.customerId);
    if (active) {
      return { name: active.name, deleted: false };
    }
    return {
      name: sale.customerName || "削除済み顧客",
      deleted: true,
    };
  }

  function openCreateModal() {
    setEditingSale(null);
    const defaultDate = selectedMonth === getCurrentMonthKey()
      ? todayString()
      : `${selectedMonth}-01`;
    setForm({
      date: defaultDate,
      customerId: customers[0]?.id ?? "",
      description: "",
      amount: "",
      status: "unbilled",
    });
    setFormError(null);
    setIsFormOpen(true);
  }

  function openEditModal(sale: Sale) {
    setEditingSale(sale);
    setForm({
      date: sale.date,
      customerId: sale.customerId,
      description: sale.description,
      amount: String(sale.amount),
      status: sale.status ?? "unbilled",
    });
    setFormError(null);
    setIsFormOpen(true);
  }

  function closeFormModal() {
    setIsFormOpen(false);
    setEditingSale(null);
    setFormError(null);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();

    if (!form.date) {
      setFormError("日付を入力してください");
      return;
    }
    if (!form.customerId) {
      setFormError("顧客を選択してください");
      return;
    }
    const trimmedDesc = form.description.trim();
    if (!trimmedDesc) {
      setFormError("内容を入力してください");
      return;
    }
    const parsedAmount = Number(form.amount);
    if (!form.amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setFormError("金額（税込）は0以上の数値で入力してください");
      return;
    }

    const selectedCustomer = customerMap.get(form.customerId);
    const resolvedCustomerName =
      selectedCustomer?.name ?? editingSale?.customerName ?? "削除済み顧客";

    let updated: Sale[];
    if (editingSale) {
      const nextBilledDate =
        form.status === "unbilled"
          ? undefined
          : editingSale.billedDate ?? todayString();
      updated = sales.map((s) =>
        s.id === editingSale.id
          ? {
              ...s,
              date: form.date,
              customerId: form.customerId,
              customerName: resolvedCustomerName,
              description: trimmedDesc,
              amount: Math.round(parsedAmount),
              status: form.status,
              billedDate: nextBilledDate,
            }
          : s
      );
    } else {
      const newSale: Sale = {
        id: `sale-${Date.now()}`,
        date: form.date,
        customerId: form.customerId,
        customerName: resolvedCustomerName,
        description: trimmedDesc,
        amount: Math.round(parsedAmount),
        status: form.status,
        ...(form.status !== "unbilled" ? { billedDate: todayString() } : {}),
      };
      updated = [newSale, ...sales];
      setSelectedMonthOverride(form.date.slice(0, 7));
    }

    saveSalesToStore(updated);
    closeFormModal();
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return;
    const updated = sales.filter((s) => s.id !== deleteTarget.id);
    saveSalesToStore(updated);
    setDeleteTarget(null);
  }

  function handleExportCsv() {
    const csv = buildSalesCsv(monthlySales, customerMap);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sales_${selectedMonth || "export"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleImportFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const text = await file.text();
    const result = parseSalesCsv(text, customers, todayString());
    if (result.validSales.length > 0) {
      const updated = [...result.validSales, ...sales];
      saveSalesToStore(updated);
    }
    setImportFeedback({
      importedCount: result.validSales.length,
      errors: result.errors,
    });
  }

  const editingCustomerMissing =
    editingSale !== null &&
    Boolean(editingSale.customerId) &&
    !customerMap.has(editingSale.customerId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">売上</h1>
          <p className="text-sm text-slate-500 mt-1">
            売上の登録・編集・削除と月別集計を行えます
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!loaded}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            CSV書き出し
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!loaded}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            CSV読み込み
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            新規売上登録
          </button>
        </div>
      </div>

      {/* CSV import feedback & errors */}
      {importFeedback && (
        <div
          role="status"
          className={`rounded-lg border p-4 text-sm space-y-2 ${
            importFeedback.errors.length > 0
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="font-medium">
              {importFeedback.importedCount} 件の売上を取り込みました
              {importFeedback.errors.length > 0 &&
                `（エラー ${importFeedback.errors.length} 件は取り込みをスキップしました）`}
            </div>
            <button
              type="button"
              onClick={() => setImportFeedback(null)}
              className="rounded border border-current px-2 py-0.5 text-xs hover:opacity-80"
            >
              閉じる
            </button>
          </div>
          {importFeedback.errors.length > 0 && (
            <ul className="list-disc pl-5 space-y-1 text-red-700">
              {importFeedback.errors.map((err, idx) => (
                <li key={`${err.line}-${idx}`}>
                  <span className="font-bold">{err.line}行目:</span> {err.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Month switcher & Monthly total */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!selectedMonth}
            onClick={() => setSelectedMonthOverride((m) => shiftMonth(m ?? selectedMonth, -1))}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            前月
          </button>
          <span className="min-w-[110px] text-center text-base font-bold text-slate-900">
            {selectedMonth ? formatMonthLabel(selectedMonth) : "---"}
          </span>
          <button
            type="button"
            disabled={!selectedMonth}
            onClick={() => setSelectedMonthOverride((m) => shiftMonth(m ?? selectedMonth, 1))}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            翌月
          </button>
        </div>

        <div className="text-right">
          <div className="text-xs text-slate-500">
            {selectedMonth ? `${formatMonthLabel(selectedMonth)} 売上合計（税込）` : "売上合計（税込）"}
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {loaded ? formatCurrency(monthlyTotal) : "---"}
          </div>
        </div>
      </div>

      {/* Sales table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-slate-600">日付</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">顧客</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">内容</th>
              <th className="px-4 py-3 text-right font-medium text-slate-600">金額（税込）</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">ステータス</th>
              <th className="px-4 py-3 text-right font-medium text-slate-600">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!loaded ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  読み込み中...
                </td>
              </tr>
            ) : monthlySales.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  {formatMonthLabel(selectedMonth)}の売上データはありません
                </td>
              </tr>
            ) : (
              monthlySales.map((sale) => {
                const customer = resolveCustomerDisplay(sale);
                const status: SaleStatus = sale.status ?? "unbilled";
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
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
                      >
                        {STATUS_LABELS[status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(sale)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        編集
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(sale)}
                        className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        削除
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sale-form-title"
        >
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <h2 id="sale-form-title" className="text-lg font-bold text-slate-900">
              {editingSale ? "売上情報の編集" : "新規売上登録"}
            </h2>

            <form onSubmit={handleSave} className="mt-4 space-y-4" noValidate>
              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    日付 <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => {
                      setForm({ ...form, date: e.target.value });
                      if (formError) setFormError(null);
                    }}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    ステータス
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as SaleStatus })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="unbilled">請求前</option>
                    <option value="billed">請求済</option>
                    <option value="paid">入金済</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  顧客 <span className="text-red-600">*</span>
                </label>
                <select
                  value={form.customerId}
                  onChange={(e) => {
                    setForm({ ...form, customerId: e.target.value });
                    if (formError) setFormError(null);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="">選択してください</option>
                  {editingCustomerMissing && editingSale && (
                    <option value={editingSale.customerId}>
                      {editingSale.customerName || "削除済み顧客"}（削除済み）
                    </option>
                  )}
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  内容 <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => {
                    setForm({ ...form, description: e.target.value });
                    if (formError) setFormError(null);
                  }}
                  placeholder="例: Webシステム保守運用"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  金額（税込） <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={form.amount}
                  onChange={(e) => {
                    setForm({ ...form, amount: e.target.value });
                    if (formError) setFormError(null);
                  }}
                  placeholder="例: 450000"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeFormModal}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  保存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sale-delete-dialog-title"
        >
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h2 id="sale-delete-dialog-title" className="text-lg font-bold text-slate-900">
              売上の削除確認
            </h2>
            <p className="mt-3 text-sm text-slate-700">
              「{deleteTarget.description}」（{formatCurrency(deleteTarget.amount)}）を削除してもよろしいですか？この操作は取り消せません。
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
              >
                削除する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
