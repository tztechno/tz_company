import {
  createSampleCustomers,
  createSampleEmployees,
  createSampleExpenses,
  createSampleInvoices,
  createSampleSales,
} from "@/lib/seed";
import type {
  Customer,
  Employee,
  Expense,
  Invoice,
  MonthlyBudget,
  Sale,
} from "@/types/company";

export const STORAGE_KEYS = {
  INITIALIZED: "tz_company_initialized",
  CUSTOMERS: "tz_company_customers",
  SALES: "tz_company_sales",
  EXPENSES: "tz_company_expenses",
  INVOICES: "tz_company_invoices",
  EMPLOYEES: "tz_company_employees",
  BUDGETS: "tz_company_budgets",
} as const;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function initializeSampleData(): void {
  if (typeof window === "undefined") return;
  if (window.localStorage.getItem(STORAGE_KEYS.INITIALIZED) === "true") {
    return;
  }

  const now = new Date();
  const customers = createSampleCustomers(now);
  const sales = createSampleSales(customers, now);
  const expenses = createSampleExpenses(now);
  const invoices = createSampleInvoices(customers, now);
  const employees = createSampleEmployees(now);

  writeJson(STORAGE_KEYS.CUSTOMERS, customers);
  writeJson(STORAGE_KEYS.SALES, sales);
  writeJson(STORAGE_KEYS.EXPENSES, expenses);
  writeJson(STORAGE_KEYS.INVOICES, invoices);
  writeJson(STORAGE_KEYS.EMPLOYEES, employees);
  window.localStorage.setItem(STORAGE_KEYS.INITIALIZED, "true");
}

export const storage = {
  getCustomers: (): Customer[] => readJson<Customer[]>(STORAGE_KEYS.CUSTOMERS, []),
  setCustomers: (data: Customer[]) => writeJson(STORAGE_KEYS.CUSTOMERS, data),

  getSales: (): Sale[] => readJson<Sale[]>(STORAGE_KEYS.SALES, []),
  setSales: (data: Sale[]) => writeJson(STORAGE_KEYS.SALES, data),

  getExpenses: (): Expense[] => readJson<Expense[]>(STORAGE_KEYS.EXPENSES, []),
  setExpenses: (data: Expense[]) => writeJson(STORAGE_KEYS.EXPENSES, data),

  getInvoices: (): Invoice[] => readJson<Invoice[]>(STORAGE_KEYS.INVOICES, []),
  setInvoices: (data: Invoice[]) => writeJson(STORAGE_KEYS.INVOICES, data),

  getEmployees: (): Employee[] => readJson<Employee[]>(STORAGE_KEYS.EMPLOYEES, []),
  setEmployees: (data: Employee[]) => writeJson(STORAGE_KEYS.EMPLOYEES, data),

  getBudgets: (): MonthlyBudget[] => readJson<MonthlyBudget[]>(STORAGE_KEYS.BUDGETS, []),
  setBudgets: (data: MonthlyBudget[]) => writeJson(STORAGE_KEYS.BUDGETS, data),
};
