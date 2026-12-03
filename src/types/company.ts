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

export interface Sale {
  id: string;
  date: string; // YYYY-MM-DD
  customerId: string;
  customerName: string;
  description: string;
  amount: number;
}

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  category: string;
  description: string;
  amount: number;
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
