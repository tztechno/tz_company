"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { initializeSampleData, storage } from "@/lib/storage";
import type { Employee } from "@/types/company";

const EMPTY_EMPLOYEES: Employee[] = [];

let cachedEmployees: Employee[] = EMPTY_EMPLOYEES;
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
  cachedEmployees = storage.getEmployees();
  hasLoaded = true;
  notifyStore();
}

function saveEmployeesToStore(updated: Employee[]) {
  storage.setEmployees(updated);
  cachedEmployees = updated;
  notifyStore();
}

function todayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface EmployeeFormState {
  name: string;
  department: string;
  role: string;
  joinedAt: string;
  email: string;
}

const EMPTY_FORM: EmployeeFormState = {
  name: "",
  department: "",
  role: "",
  joinedAt: "",
  email: "",
};

export function EmployeesManager() {
  const employees = useSyncExternalStore(
    subscribeStore,
    () => cachedEmployees,
    () => EMPTY_EMPLOYEES
  );
  const loaded = useSyncExternalStore(
    subscribeStore,
    () => hasLoaded,
    () => false
  );

  const [selectedDepartment, setSelectedDepartment] = useState<string>("all");

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);

  useEffect(() => {
    loadStoreFromStorage();
  }, []);

  const departments = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      const dept = e.department.trim();
      if (dept) set.add(dept);
    });
    return Array.from(set);
  }, [employees]);

  const effectiveDepartment =
    selectedDepartment === "all" || departments.includes(selectedDepartment)
      ? selectedDepartment
      : "all";

  const filteredEmployees = useMemo(() => {
    if (effectiveDepartment === "all") return employees;
    return employees.filter((e) => e.department.trim() === effectiveDepartment);
  }, [employees, effectiveDepartment]);

  function openCreateModal() {
    setEditingEmployee(null);
    setForm({
      name: "",
      department: effectiveDepartment === "all" ? "" : effectiveDepartment,
      role: "",
      joinedAt: todayString(),
      email: "",
    });
    setFormError(null);
    setIsFormOpen(true);
  }

  function openEditModal(employee: Employee) {
    setEditingEmployee(employee);
    setForm({
      name: employee.name,
      department: employee.department,
      role: employee.role,
      joinedAt: employee.joinedAt,
      email: employee.email,
    });
    setFormError(null);
    setIsFormOpen(true);
  }

  function closeFormModal() {
    setIsFormOpen(false);
    setEditingEmployee(null);
    setFormError(null);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setFormError("氏名は必須です");
      return;
    }
    const trimmedDept = form.department.trim();
    if (!trimmedDept) {
      setFormError("部署は必須です");
      return;
    }

    let updated: Employee[];
    if (editingEmployee) {
      updated = employees.map((emp) =>
        emp.id === editingEmployee.id
          ? {
              ...emp,
              name: trimmedName,
              department: trimmedDept,
              role: form.role.trim(),
              joinedAt: form.joinedAt,
              email: form.email.trim(),
            }
          : emp
      );
    } else {
      const newEmployee: Employee = {
        id: `emp-${Date.now()}`,
        name: trimmedName,
        department: trimmedDept,
        role: form.role.trim(),
        joinedAt: form.joinedAt || todayString(),
        email: form.email.trim(),
      };
      updated = [newEmployee, ...employees];
    }

    saveEmployeesToStore(updated);
    closeFormModal();
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return;
    const updated = employees.filter((emp) => emp.id !== deleteTarget.id);
    saveEmployeesToStore(updated);
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">社員</h1>
          <p className="text-sm text-slate-500 mt-1">
            社員の登録・編集・削除・部署別絞り込みを行えます
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
        >
          新規社員登録
        </button>
      </div>

      {/* Headcount & Department filter */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="dept-filter" className="text-sm font-medium text-slate-700">
            部署で絞り込み:
          </label>
          <select
            id="dept-filter"
            value={effectiveDepartment}
            onChange={(e) => setSelectedDepartment(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          >
            <option value="all">すべての部署</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4 text-sm">
          <div>
            <span className="text-slate-500">在籍人数：</span>
            <span className="font-bold text-slate-900">
              {loaded ? `${employees.length} 名` : "---"}
            </span>
          </div>
          {loaded && effectiveDepartment !== "all" && (
            <div>
              <span className="text-slate-500">表示中：</span>
              <span className="font-bold text-slate-900">
                {filteredEmployees.length} 名
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Employees table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left font-medium text-slate-600">氏名</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">部署</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">役職</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">入社日</th>
              <th className="px-4 py-3 text-left font-medium text-slate-600">メール</th>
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
            ) : filteredEmployees.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  該当する社員データがありません
                </td>
              </tr>
            ) : (
              filteredEmployees.map((employee) => (
                <tr key={employee.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                    {employee.name}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {employee.department}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                    {employee.role || "-"}
                  </td>
                  <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                    {employee.joinedAt || "-"}
                  </td>
                  <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                    {employee.email || "-"}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(employee)}
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      編集
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(employee)}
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
          aria-labelledby="employee-form-title"
        >
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <h2 id="employee-form-title" className="text-lg font-bold text-slate-900">
              {editingEmployee ? "社員情報の編集" : "新規社員登録"}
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
                  氏名 <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    if (formError) setFormError(null);
                  }}
                  placeholder="例: 山田 太郎"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    部署 <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    list="department-options"
                    value={form.department}
                    onChange={(e) => {
                      setForm({ ...form, department: e.target.value });
                      if (formError) setFormError(null);
                    }}
                    placeholder="例: 開発部"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                  <datalist id="department-options">
                    {departments.map((dept) => (
                      <option key={dept} value={dept} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">役職</label>
                  <input
                    type="text"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    placeholder="例: エンジニア"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">入社日</label>
                  <input
                    type="date"
                    value={form.joinedAt}
                    onChange={(e) => setForm({ ...form, joinedAt: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">メール</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="例: yamada@tz-company.example.jp"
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
          aria-labelledby="employee-delete-dialog-title"
        >
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h2 id="employee-delete-dialog-title" className="text-lg font-bold text-slate-900">
              社員の削除確認
            </h2>
            <p className="mt-3 text-sm text-slate-700">
              「{deleteTarget.name}」を削除してもよろしいですか？この操作は取り消せません。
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
