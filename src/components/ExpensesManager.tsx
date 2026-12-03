"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { initializeSampleData, storage } from "@/lib/storage";
import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseCategory,
} from "@/types/company";

const EMPTY_EXPENSES: Expense[] = [];

let cachedExpenses: Expense[] = EMPTY_EXPENSES;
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

function loadStoreFromStorage() {
  initializeSampleData();
  cachedExpenses = storage.getExpenses();
  if (!cachedCurrentMonth) {
    cachedCurrentMonth = getCurrentMonthKey();
  }
  hasLoaded = true;
  notifyStore();
}

function saveExpensesToStore(updated: Expense[]) {
  storage.setExpenses(updated);
  cachedExpenses = updated;
  notifyStore();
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

function normalizeCategory(raw: string): ExpenseCategory {
  if ((EXPENSE_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as ExpenseCategory;
  }
  if (raw === "地代家賃") return "家賃";
  if (raw === "旅費交通費") return "交通費";
  return "その他";
}

interface ExpenseFormState {
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: string;
  payer: string;
}

export function ExpensesManager() {
  const expenses = useSyncExternalStore(
    subscribeStore,
    () => cachedExpenses,
    () => EMPTY_EXPENSES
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
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [form, setForm] = useState<ExpenseFormState>({
    date: "",
    category: "その他",
    description: "",
    amount: "",
    payer: "",
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  useEffect(() => {
    loadStoreFromStorage();
  }, []);

  const monthlyExpenses = useMemo(() => {
    if (!selectedMonth) return EMPTY_EXPENSES;
    return expenses
      .filter((e) => e.date.startsWith(selectedMonth))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, selectedMonth]);

  const categoryTotals = useMemo(() => {
    const totals: Record<ExpenseCategory, number> = {
      人件費: 0,
      家賃: 0,
      仕入: 0,
      広告: 0,
      交通費: 0,
      その他: 0,
    };
    monthlyExpenses.forEach((expense) => {
      const cat = normalizeCategory(expense.category);
      totals[cat] += expense.amount;
    });
    return totals;
  }, [monthlyExpenses]);

  const grandTotal = useMemo(() => {
    return EXPENSE_CATEGORIES.reduce((sum, cat) => sum + categoryTotals[cat], 0);
  }, [categoryTotals]);

  function openCreateModal() {
    setEditingExpense(null);
    const defaultDate =
      selectedMonth === getCurrentMonthKey() ? todayString() : `${selectedMonth}-01`;
    setForm({
      date: defaultDate,
      category: "その他",
      description: "",
      amount: "",
      payer: "会社",
    });
    setFormError(null);
    setIsFormOpen(true);
  }

  function openEditModal(expense: Expense) {
    setEditingExpense(expense);
    setForm({
      date: expense.date,
      category: normalizeCategory(expense.category),
      description: expense.description,
      amount: String(expense.amount),
      payer: expense.payer ?? "",
    });
    setFormError(null);
    setIsFormOpen(true);
  }

  function closeFormModal() {
    setIsFormOpen(false);
    setEditingExpense(null);
    setFormError(null);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();

    if (!form.date) {
      setFormError("日付を入力してください");
      return;
    }
    const trimmedDesc = form.description.trim();
    if (!trimmedDesc) {
      setFormError("内容を入力してください");
      return;
    }
    const parsedAmount = Number(form.amount);
    if (!form.amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setFormError("金額は0以上の数値で入力してください");
      return;
    }

    const trimmedPayer = form.payer.trim();

    let updated: Expense[];
    if (editingExpense) {
      updated = expenses.map((item) =>
        item.id === editingExpense.id
          ? {
              ...item,
              date: form.date,
              category: form.category,
              description: trimmedDesc,
              amount: Math.round(parsedAmount),
              payer: trimmedPayer,
            }
          : item
      );
    } else {
      const newExpense: Expense = {
        id: `exp-${Date.now()}`,
        date: form.date,
        category: form.category,
        description: trimmedDesc,
        amount: Math.round(parsedAmount),
        payer: trimmedPayer,
      };
      updated = [newExpense, ...expenses];
      setSelectedMonthOverride(form.date.slice(0, 7));
    }

    saveExpensesToStore(updated);
    closeFormModal();
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return;
    const updated = expenses.filter((item) => item.id !== deleteTarget.id);
    saveExpensesToStore(updated);
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">経費</h1>
          <p className="text-sm text-slate-500 mt-1">
            経費の登録・編集・削除と月別・カテゴリ別集計を行えます
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
        >
          新規経費登録
        </button>
      </div>

      {/* Month switcher & Grand total */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!selectedMonth}
              onClick={() =>
                setSelectedMonthOverride((m) => shiftMonth(m ?? selectedMonth, -1))
              }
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
              onClick={() =>
                setSelectedMonthOverride((m) => shiftMonth(m ?? selectedMonth, 1))
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              翌月
            </button>
          </div>

          <div className="text-right">
            <div className="text-xs text-slate-500">
              {selectedMonth ? `${formatMonthLabel(selectedMonth)} 経費総合計` : "経費総合計"}
            </div>
            <div className="text-2xl font-bold text-slate-900">
              {loaded ? formatCurrency(grandTotal) : "---"}
            </div>
          </div>
        </div>

        {/* Category breakdown */}
        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:grid-cols-6">
          {EXPENSE_CATEGORIES.map((category) => (
            <div
              key={category}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
            >
              <div className="text-xs text-slate-500">{category}</div>
              <div className="mt-1 text-sm font-bold text-slate-900">
                {loaded ? formatCurrency(categoryTotals[category]) : "---"}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Expenses table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-slate-600">日付</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">カテゴリ</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">内容</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">支払者</th>
              <th className="px-4 py-3 text-right font-medium text-slate-600">金額</th>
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
            ) : monthlyExpenses.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  {formatMonthLabel(selectedMonth)}の経費データはありません
                </td>
              </tr>
            ) : (
              monthlyExpenses.map((expense) => {
                const categoryLabel = normalizeCategory(expense.category);
                return (
                  <tr key={expense.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {expense.date}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {categoryLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-900 min-w-[180px]">
                      {expense.description}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {expense.payer || "-"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900 whitespace-nowrap">
                      {formatCurrency(expense.amount)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(expense)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        編集
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(expense)}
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
          aria-labelledby="expense-form-title"
        >
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <h2 id="expense-form-title" className="text-lg font-bold text-slate-900">
              {editingExpense ? "経費情報の編集" : "新規経費登録"}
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
                    カテゴリ <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as ExpenseCategory })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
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
                  placeholder="例: オフィス賃料"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    金額 <span className="text-red-600">*</span>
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
                    placeholder="例: 240000"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    支払者
                  </label>
                  <input
                    type="text"
                    value={form.payer}
                    onChange={(e) => setForm({ ...form, payer: e.target.value })}
                    placeholder="例: 会社 / 山田 太郎"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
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
          aria-labelledby="expense-delete-dialog-title"
        >
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h2 id="expense-delete-dialog-title" className="text-lg font-bold text-slate-900">
              経費の削除確認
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
