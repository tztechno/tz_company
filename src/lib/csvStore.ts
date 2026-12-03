import {
  parseBudgetsCsv,
  parseCustomersCsv,
  parseEmployeesCsv,
  parseExpensesCsv,
  parseSalesCsv,
} from "@/lib/csvCodec";
import type {
  Customer,
  Employee,
  Expense,
  MonthlyBudget,
  Sale,
} from "@/types/company";

const LEGACY_LOCAL_STORAGE_KEYS = [
  "tz_company_initialized",
  "tz_company_customers",
  "tz_company_sales",
  "tz_company_expenses",
  "tz_company_invoices",
  "tz_company_employees",
  "tz_company_budgets",
] as const;

export interface CsvStoreSnapshot {
  customers: Customer[];
  sales: Sale[];
  expenses: Expense[];
  employees: Employee[];
  budgets: MonthlyBudget[];
  today: string;
  currentMonth: string;
  recentMonths: string[];
  loaded: boolean;
}

const EMPTY_SNAPSHOT: CsvStoreSnapshot = {
  customers: [],
  sales: [],
  expenses: [],
  employees: [],
  budgets: [],
  today: "",
  currentMonth: "",
  recentMonths: [],
  loaded: false,
};

let snapshot: CsvStoreSnapshot = EMPTY_SNAPSHOT;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function subscribeCsvStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCsvStoreSnapshot(): CsvStoreSnapshot {
  return snapshot;
}

export function getCsvStoreServerSnapshot(): CsvStoreSnapshot {
  return EMPTY_SNAPSHOT;
}

function updateSnapshot(patch: Partial<CsvStoreSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

export function getTodayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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

export function clearLegacyLocalStorage(): void {
  if (typeof window === "undefined") return;
  try {
    LEGACY_LOCAL_STORAGE_KEYS.forEach((key) => {
      window.localStorage.removeItem(key);
    });
  } catch {
    // Ignore storage access errors
  }
}

async function fetchCsvText(path: string): Promise<string> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) return "";
  return res.text();
}

export function loadCsvStoreOnce(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  clearLegacyLocalStorage();
  if (snapshot.loaded) return Promise.resolve();
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const today = getTodayString();
    const currentMonth = today.slice(0, 7);
    const recentMonths = buildRecentMonths(6);

    const [customersText, salesText, expensesText, employeesText, budgetsText] =
      await Promise.all([
        fetchCsvText("/data/customers.csv"),
        fetchCsvText("/data/sales.csv"),
        fetchCsvText("/data/expenses.csv"),
        fetchCsvText("/data/employees.csv"),
        fetchCsvText("/data/budgets.csv"),
      ]);

    const customers = parseCustomersCsv(customersText, today).items;
    const sales = parseSalesCsv(salesText, customers, today).items;
    const expenses = parseExpensesCsv(expensesText).items;
    const employees = parseEmployeesCsv(employeesText).items;
    const budgets = parseBudgetsCsv(budgetsText).items;

    updateSnapshot({
      customers,
      sales,
      expenses,
      employees,
      budgets,
      today,
      currentMonth,
      recentMonths,
      loaded: true,
    });
  })().finally(() => {
    loadPromise = null;
  });

  return loadPromise;
}

export function setCustomersData(customers: Customer[]): void {
  updateSnapshot({ customers });
}

export function setSalesData(sales: Sale[]): void {
  updateSnapshot({ sales });
}

export function setExpensesData(expenses: Expense[]): void {
  updateSnapshot({ expenses });
}

export function setEmployeesData(employees: Employee[]): void {
  updateSnapshot({ employees });
}

export function setBudgetsData(budgets: MonthlyBudget[]): void {
  updateSnapshot({ budgets });
}
