import type {
  Customer,
  Employee,
  Expense,
  MonthlyBudget,
  Sale,
  SaleStatus,
} from "@/types/company";

export interface CsvImportError {
  line: number;
  message: string;
}

export interface CsvParseResult<T> {
  items: T[];
  errors: CsvImportError[];
}

const STATUS_TO_LABEL: Record<SaleStatus, string> = {
  unbilled: "請求前",
  billed: "請求済",
  paid: "入金済",
};

const LABEL_TO_STATUS: Record<string, SaleStatus> = {
  請求前: "unbilled",
  請求済: "billed",
  入金済: "paid",
  unbilled: "unbilled",
  billed: "billed",
  paid: "paid",
};

export function escapeCsvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function parseCsvRow(line: string): string[] | null {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      if (current.length > 0) return null;
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }

  if (inQuotes) return null;
  fields.push(current);
  return fields;
}

function splitLines(rawText: string): string[] {
  return rawText
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n");
}

function isValidYmdDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function isValidMonthKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

/* -------------------- Customers -------------------- */

export function buildCustomersCsv(customers: Customer[]): string {
  const header = ["id", "会社名", "担当者名", "メール", "電話", "住所", "メモ", "作成日"].join(",");
  const rows = customers.map((c) =>
    [
      escapeCsvField(c.id),
      escapeCsvField(c.name),
      escapeCsvField(c.contactName),
      escapeCsvField(c.email),
      escapeCsvField(c.phone),
      escapeCsvField(c.address),
      escapeCsvField(c.notes ?? ""),
      escapeCsvField(c.createdAt),
    ].join(",")
  );
  return `\uFEFF${[header, ...rows].join("\r\n")}`;
}

export function parseCustomersCsv(
  rawText: string,
  today: string
): CsvParseResult<Customer> {
  const lines = splitLines(rawText);
  const items: Customer[] = [];
  const errors: CsvImportError[] = [];
  const baseTs = Date.now();

  lines.forEach((rawLine, idx) => {
    const lineNumber = idx + 1;
    if (rawLine.trim() === "") return;

    const cols = parseCsvRow(rawLine);
    if (!cols) {
      errors.push({ line: lineNumber, message: "CSVの引用符（\"）の形式が不正です" });
      return;
    }

    if (
      lineNumber === 1 &&
      cols.length >= 2 &&
      (cols[0].trim() === "id" || cols[0].trim() === "会社名")
    ) {
      return;
    }

    // Support 8 columns (with id) or 7 columns (without id)
    if (cols.length !== 8 && cols.length !== 7) {
      errors.push({
        line: lineNumber,
        message: `列数が不正です（7列または8列必要ですが ${cols.length}列です）`,
      });
      return;
    }

    const hasId = cols.length === 8;
    const id = hasId ? cols[0].trim() || `cust-${baseTs}-${lineNumber}` : `cust-${baseTs}-${lineNumber}`;
    const offset = hasId ? 1 : 0;
    const name = cols[offset].trim();
    const contactName = cols[offset + 1].trim();
    const email = cols[offset + 2].trim();
    const phone = cols[offset + 3].trim();
    const address = cols[offset + 4].trim();
    const notes = cols[offset + 5].trim();
    const createdAt = cols[offset + 6].trim() || today;

    if (!name) {
      errors.push({ line: lineNumber, message: "会社名が空です" });
      return;
    }

    items.push({
      id,
      name,
      contactName,
      email,
      phone,
      address,
      notes,
      createdAt,
    });
  });

  return { items, errors };
}

/* -------------------- Sales -------------------- */

export function buildSalesCsv(
  sales: Sale[],
  customerMap: Map<string, Customer>,
  includeBilledDate = true
): string {
  const headers = includeBilledDate
    ? ["日付", "顧客名", "内容", "金額", "ステータス", "請求日"]
    : ["日付", "顧客名", "内容", "金額", "ステータス"];
  const header = headers.join(",");

  const rows = sales.map((sale) => {
    const customerName =
      customerMap.get(sale.customerId)?.name ?? sale.customerName ?? "";
    const statusLabel = STATUS_TO_LABEL[sale.status ?? "unbilled"];
    const base = [
      escapeCsvField(sale.date),
      escapeCsvField(customerName),
      escapeCsvField(sale.description),
      escapeCsvField(String(sale.amount)),
      escapeCsvField(statusLabel),
    ];
    if (includeBilledDate) {
      base.push(escapeCsvField(sale.billedDate ?? ""));
    }
    return base.join(",");
  });
  return `\uFEFF${[header, ...rows].join("\r\n")}`;
}

export function parseSalesCsv(
  rawText: string,
  customers: Customer[],
  today: string
): CsvParseResult<Sale> {
  const lines = splitLines(rawText);
  const customerByName = new Map<string, Customer>();
  customers.forEach((c) => customerByName.set(c.name.trim(), c));

  const items: Sale[] = [];
  const errors: CsvImportError[] = [];
  const baseTs = Date.now();

  lines.forEach((rawLine, idx) => {
    const lineNumber = idx + 1;
    if (rawLine.trim() === "") return;

    const cols = parseCsvRow(rawLine);
    if (!cols) {
      errors.push({ line: lineNumber, message: "CSVの引用符（\"）の形式が不正です" });
      return;
    }

    if (
      lineNumber === 1 &&
      cols.length >= 5 &&
      cols[0].trim() === "日付" &&
      cols[1].trim() === "顧客名" &&
      cols[2].trim() === "内容" &&
      cols[3].trim() === "金額" &&
      cols[4].trim() === "ステータス"
    ) {
      return;
    }

    if (cols.length !== 5 && cols.length !== 6) {
      errors.push({
        line: lineNumber,
        message: `列数が不正です（5列または6列必要ですが ${cols.length}列です）`,
      });
      return;
    }

    const rawDate = cols[0].trim();
    const rawCustomer = cols[1].trim();
    const rawDesc = cols[2].trim();
    const rawAmount = cols[3].trim();
    const rawStatus = cols[4].trim();
    const rawBilledDate = cols.length === 6 ? cols[5].trim() : "";

    const rowErrors: string[] = [];
    if (!isValidYmdDate(rawDate)) {
      rowErrors.push("日付は YYYY-MM-DD 形式で正しい日付を指定してください");
    }
    if (!rawCustomer) {
      rowErrors.push("顧客名が空です");
    }
    if (!rawDesc) {
      rowErrors.push("内容が空です");
    }
    const parsedAmount = Number(rawAmount);
    if (
      !rawAmount ||
      !Number.isFinite(parsedAmount) ||
      !Number.isInteger(parsedAmount) ||
      parsedAmount < 0
    ) {
      rowErrors.push("金額は0以上の整数で指定してください");
    }
    const mappedStatus = LABEL_TO_STATUS[rawStatus];
    if (!mappedStatus) {
      rowErrors.push("ステータスは「請求前」「請求済」「入金済」のいずれかを指定してください");
    }
    if (rawBilledDate && !isValidYmdDate(rawBilledDate)) {
      rowErrors.push("請求日は YYYY-MM-DD 形式で指定してください");
    }

    if (rowErrors.length > 0) {
      errors.push({ line: lineNumber, message: rowErrors.join(" / ") });
      return;
    }

    const matchedCustomer = customerByName.get(rawCustomer);
    const resolvedBilledDate =
      mappedStatus === "unbilled"
        ? undefined
        : rawBilledDate || today;

    items.push({
      id: `sale-${baseTs}-${lineNumber}`,
      date: rawDate,
      customerId: matchedCustomer?.id ?? "",
      customerName: matchedCustomer?.name ?? rawCustomer,
      description: rawDesc,
      amount: parsedAmount,
      status: mappedStatus,
      ...(resolvedBilledDate ? { billedDate: resolvedBilledDate } : {}),
    });
  });

  return { items, errors };
}

/* -------------------- Expenses -------------------- */

export function buildExpensesCsv(expenses: Expense[]): string {
  const header = ["日付", "カテゴリ", "内容", "金額", "支払者"].join(",");
  const rows = expenses.map((e) =>
    [
      escapeCsvField(e.date),
      escapeCsvField(e.category),
      escapeCsvField(e.description),
      escapeCsvField(String(e.amount)),
      escapeCsvField(e.payer ?? ""),
    ].join(",")
  );
  return `\uFEFF${[header, ...rows].join("\r\n")}`;
}

export function parseExpensesCsv(rawText: string): CsvParseResult<Expense> {
  const lines = splitLines(rawText);
  const items: Expense[] = [];
  const errors: CsvImportError[] = [];
  const baseTs = Date.now();

  lines.forEach((rawLine, idx) => {
    const lineNumber = idx + 1;
    if (rawLine.trim() === "") return;

    const cols = parseCsvRow(rawLine);
    if (!cols) {
      errors.push({ line: lineNumber, message: "CSVの引用符（\"）の形式が不正です" });
      return;
    }

    if (
      lineNumber === 1 &&
      cols.length >= 4 &&
      cols[0].trim() === "日付" &&
      cols[1].trim() === "カテゴリ"
    ) {
      return;
    }

    if (cols.length !== 5) {
      errors.push({
        line: lineNumber,
        message: `列数が不正です（5列必要ですが ${cols.length}列です）`,
      });
      return;
    }

    const [rawDate, rawCategory, rawDesc, rawAmount, rawPayer] = cols.map((v) =>
      v.trim()
    );
    const rowErrors: string[] = [];

    if (!isValidYmdDate(rawDate)) {
      rowErrors.push("日付は YYYY-MM-DD 形式で指定してください");
    }
    if (!rawCategory) {
      rowErrors.push("カテゴリが空です");
    }
    if (!rawDesc) {
      rowErrors.push("内容が空です");
    }
    const parsedAmount = Number(rawAmount);
    if (
      !rawAmount ||
      !Number.isFinite(parsedAmount) ||
      !Number.isInteger(parsedAmount) ||
      parsedAmount < 0
    ) {
      rowErrors.push("金額は0以上の整数で指定してください");
    }

    if (rowErrors.length > 0) {
      errors.push({ line: lineNumber, message: rowErrors.join(" / ") });
      return;
    }

    items.push({
      id: `exp-${baseTs}-${lineNumber}`,
      date: rawDate,
      category: rawCategory,
      description: rawDesc,
      amount: parsedAmount,
      payer: rawPayer,
    });
  });

  return { items, errors };
}

/* -------------------- Employees -------------------- */

export function buildEmployeesCsv(employees: Employee[]): string {
  const header = ["氏名", "部署", "役職", "入社日", "メール"].join(",");
  const rows = employees.map((emp) =>
    [
      escapeCsvField(emp.name),
      escapeCsvField(emp.department),
      escapeCsvField(emp.role),
      escapeCsvField(emp.joinedAt),
      escapeCsvField(emp.email),
    ].join(",")
  );
  return `\uFEFF${[header, ...rows].join("\r\n")}`;
}

export function parseEmployeesCsv(rawText: string): CsvParseResult<Employee> {
  const lines = splitLines(rawText);
  const items: Employee[] = [];
  const errors: CsvImportError[] = [];
  const baseTs = Date.now();

  lines.forEach((rawLine, idx) => {
    const lineNumber = idx + 1;
    if (rawLine.trim() === "") return;

    const cols = parseCsvRow(rawLine);
    if (!cols) {
      errors.push({ line: lineNumber, message: "CSVの引用符（\"）の形式が不正です" });
      return;
    }

    if (
      lineNumber === 1 &&
      cols.length >= 2 &&
      cols[0].trim() === "氏名" &&
      cols[1].trim() === "部署"
    ) {
      return;
    }

    if (cols.length !== 5) {
      errors.push({
        line: lineNumber,
        message: `列数が不正です（5列必要ですが ${cols.length}列です）`,
      });
      return;
    }

    const [name, department, role, joinedAt, email] = cols.map((v) => v.trim());
    const rowErrors: string[] = [];

    if (!name) rowErrors.push("氏名が空です");
    if (!department) rowErrors.push("部署が空です");
    if (joinedAt && !isValidYmdDate(joinedAt)) {
      rowErrors.push("入社日は YYYY-MM-DD 形式で指定してください");
    }

    if (rowErrors.length > 0) {
      errors.push({ line: lineNumber, message: rowErrors.join(" / ") });
      return;
    }

    items.push({
      id: `emp-${baseTs}-${lineNumber}`,
      name,
      department,
      role,
      joinedAt,
      email,
    });
  });

  return { items, errors };
}

/* -------------------- Budgets -------------------- */

export function buildBudgetsCsv(budgets: MonthlyBudget[]): string {
  const header = ["対象月", "売上予算", "経費予算"].join(",");
  const rows = budgets.map((b) =>
    [
      escapeCsvField(b.month),
      escapeCsvField(String(b.salesBudget)),
      escapeCsvField(String(b.expensesBudget)),
    ].join(",")
  );
  return `\uFEFF${[header, ...rows].join("\r\n")}`;
}

export function parseBudgetsCsv(rawText: string): CsvParseResult<MonthlyBudget> {
  const lines = splitLines(rawText);
  const items: MonthlyBudget[] = [];
  const errors: CsvImportError[] = [];

  lines.forEach((rawLine, idx) => {
    const lineNumber = idx + 1;
    if (rawLine.trim() === "") return;

    const cols = parseCsvRow(rawLine);
    if (!cols) {
      errors.push({ line: lineNumber, message: "CSVの引用符（\"）の形式が不正です" });
      return;
    }

    if (
      lineNumber === 1 &&
      cols.length >= 3 &&
      cols[0].trim() === "対象月"
    ) {
      return;
    }

    if (cols.length !== 3) {
      errors.push({
        line: lineNumber,
        message: `列数が不正です（3列必要ですが ${cols.length}列です）`,
      });
      return;
    }

    const [month, rawSalesBudget, rawExpensesBudget] = cols.map((v) => v.trim());
    const rowErrors: string[] = [];

    if (!isValidMonthKey(month)) {
      rowErrors.push("対象月は YYYY-MM 形式で指定してください");
    }
    const salesBudget = Number(rawSalesBudget);
    if (!rawSalesBudget || !Number.isFinite(salesBudget) || salesBudget < 0) {
      rowErrors.push("売上予算は0以上の数値で指定してください");
    }
    const expensesBudget = Number(rawExpensesBudget);
    if (!rawExpensesBudget || !Number.isFinite(expensesBudget) || expensesBudget < 0) {
      rowErrors.push("経費予算は0以上の数値で指定してください");
    }

    if (rowErrors.length > 0) {
      errors.push({ line: lineNumber, message: rowErrors.join(" / ") });
      return;
    }

    items.push({
      month,
      salesBudget: Math.round(salesBudget),
      expensesBudget: Math.round(expensesBudget),
    });
  });

  return { items, errors };
}
