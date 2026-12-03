"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { initializeSampleData, storage } from "@/lib/storage";
import type { Customer, Sale } from "@/types/company";

const EMPTY_CUSTOMERS: Customer[] = [];
const EMPTY_SALES: Sale[] = [];

let cachedCustomers: Customer[] = EMPTY_CUSTOMERS;
let cachedSales: Sale[] = EMPTY_SALES;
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
  cachedCustomers = storage.getCustomers();
  cachedSales = storage.getSales();
  hasLoaded = true;
  notifyStore();
}

function saveCustomersToStore(updated: Customer[]) {
  storage.setCustomers(updated);
  cachedCustomers = updated;
  notifyStore();
}

interface CustomerFormState {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
}

const EMPTY_FORM: CustomerFormState = {
  name: "",
  contactName: "",
  email: "",
  phone: "",
  address: "",
  notes: "",
};

function todayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function CustomersManager() {
  const customers = useSyncExternalStore(
    subscribeStore,
    () => cachedCustomers,
    () => EMPTY_CUSTOMERS
  );
  const sales = useSyncExternalStore(
    subscribeStore,
    () => cachedSales,
    () => EMPTY_SALES
  );
  const loaded = useSyncExternalStore(
    subscribeStore,
    () => hasLoaded,
    () => false
  );
  const [searchQuery, setSearchQuery] = useState("");

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  useEffect(() => {
    loadStoreFromStorage();
  }, []);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q)
    );
  }, [customers, searchQuery]);

  const linkedSalesCount = useMemo(() => {
    if (!deleteTarget) return 0;
    return sales.filter((s) => s.customerId === deleteTarget.id).length;
  }, [deleteTarget, sales]);

  function openCreateModal() {
    setEditingCustomer(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setIsFormOpen(true);
  }

  function openEditModal(customer: Customer) {
    setEditingCustomer(customer);
    setForm({
      name: customer.name,
      contactName: customer.contactName,
      email: customer.email,
      phone: customer.phone,
      address: customer.address,
      notes: customer.notes ?? "",
    });
    setFormError(null);
    setIsFormOpen(true);
  }

  function closeFormModal() {
    setIsFormOpen(false);
    setEditingCustomer(null);
    setFormError(null);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setFormError("会社名は必須です");
      return;
    }

    let updated: Customer[];
    if (editingCustomer) {
      updated = customers.map((c) =>
        c.id === editingCustomer.id
          ? {
              ...c,
              name: trimmedName,
              contactName: form.contactName.trim(),
              email: form.email.trim(),
              phone: form.phone.trim(),
              address: form.address.trim(),
              notes: form.notes.trim(),
            }
          : c
      );
    } else {
      const newCustomer: Customer = {
        id: `cust-${Date.now()}`,
        name: trimmedName,
        contactName: form.contactName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        notes: form.notes.trim(),
        createdAt: todayString(),
      };
      updated = [newCustomer, ...customers];
    }

    saveCustomersToStore(updated);
    closeFormModal();
  }

  function handleConfirmDelete() {
    if (!deleteTarget || linkedSalesCount > 0) return;
    const updated = customers.filter((c) => c.id !== deleteTarget.id);
    saveCustomersToStore(updated);
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">顧客</h1>
          <p className="text-sm text-slate-500 mt-1">
            顧客情報の登録・編集・削除・検索を行えます
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
        >
          新規顧客登録
        </button>
      </div>

      {/* Search bar */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="会社名・担当者名で検索..."
          aria-label="会社名・担当者名で検索"
          className="w-full max-w-sm rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
          >
            クリア
          </button>
        )}
        {loaded && (
          <span className="text-sm text-slate-500">
            {filteredCustomers.length} 件
            {searchQuery.trim() ? `（全 ${customers.length} 件中）` : ""}
          </span>
        )}
      </div>

      {/* Customer table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-slate-600">会社名</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">担当者名</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">メール</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">電話</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">住所</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">メモ</th>
              <th className="px-4 py-3 text-right font-medium text-slate-600">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!loaded ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  読み込み中...
                </td>
              </tr>
            ) : filteredCustomers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  {searchQuery.trim()
                    ? "検索条件に一致する顧客が見つかりません"
                    : "顧客が登録されていません"}
                </td>
              </tr>
            ) : (
              filteredCustomers.map((customer) => (
                <tr key={customer.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                    {customer.name}
                  </td>
                  <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                    {customer.contactName || "-"}
                  </td>
                  <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                    {customer.email || "-"}
                  </td>
                  <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                    {customer.phone || "-"}
                  </td>
                  <td className="px-4 py-3 text-slate-700 min-w-[180px]">
                    {customer.address || "-"}
                  </td>
                  <td className="px-4 py-3 text-slate-600 max-w-[220px] truncate" title={customer.notes ?? ""}>
                    {customer.notes || "-"}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(customer)}
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      編集
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(customer)}
                      className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      削除
                    </button>
                  </td>
                </tr>
              ))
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
          aria-labelledby="customer-form-title"
        >
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <h2 id="customer-form-title" className="text-lg font-bold text-slate-900">
              {editingCustomer ? "顧客情報の編集" : "新規顧客登録"}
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

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  会社名 <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    if (formError) setFormError(null);
                  }}
                  placeholder="例: 株式会社サンプル"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">担当者名</label>
                  <input
                    type="text"
                    value={form.contactName}
                    onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                    placeholder="例: 山田 太郎"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">電話</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="例: 03-1234-5678"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">メール</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="例: info@example.jp"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">住所</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="例: 東京都千代田区..."
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">メモ</label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="取引条件や備考など"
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
          aria-labelledby="delete-dialog-title"
        >
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h2 id="delete-dialog-title" className="text-lg font-bold text-slate-900">
              顧客の削除確認
            </h2>

            {linkedSalesCount > 0 ? (
              <div className="mt-3 space-y-4">
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-3">
                  「{deleteTarget.name}」には売上データ（{linkedSalesCount}件）が紐づいているため削除できません。
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                  >
                    閉じる
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-4">
                <p className="text-sm text-slate-700">
                  「{deleteTarget.name}」を削除してもよろしいですか？この操作は取り消せません。
                </p>
                <div className="flex justify-end gap-2">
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
            )}
          </div>
        </div>
      )}
    </div>
  );
}
