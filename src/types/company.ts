export interface Customer {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  notes?: string;
  createdAt: string;
}

export type SaleStatus = "unbilled" | "billed" | "paid";

export interface Sale {
  id: string;
  date: string; // YYYY-MM-DD
  customerId: string;
  customerName: string;
  description: string;
  amount: number;
  status?: SaleStatus;
  billedDate?: string; // YYYY-MM-DD
  paidDate?: string; // YYYY-MM-DD
}

export const EXPENSE_CATEGORIES = [
  "人件費",
  "家賃",
  "仕入",
  "広告",
  "交通費",
  "その他",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  category: string;
  description: string;
  amount: number;
  payer?: string;
}

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue";

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  amount: number;
  status: InvoiceStatus;
}

export interface Employee {
  id: string;
  name: string;
  department: string;
  role: string;
  email: string;
  joinedAt: string; // YYYY-MM-DD
}

export interface MonthlyBudget {
  month: string; // YYYY-MM
  salesBudget: number;
  expensesBudget: number;
}
