import type { Customer, Sale, SaleStatus } from "@/types/company";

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

function escapeCsvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildSalesCsv(
  sales: Sale[],
  customerMap: Map<string, Customer>
): string {
  const header = ["日付", "顧客名", "内容", "金額", "ステータス"].join(",");
  const rows = sales.map((sale) => {
    const customerName =
      customerMap.get(sale.customerId)?.name ?? sale.customerName ?? "";
    const statusLabel = STATUS_TO_LABEL[sale.status ?? "unbilled"];
    return [
      escapeCsvField(sale.date),
      escapeCsvField(customerName),
      escapeCsvField(sale.description),
      escapeCsvField(String(sale.amount)),
      escapeCsvField(statusLabel),
    ].join(",");
  });
  return `\uFEFF${[header, ...rows].join("\r\n")}`;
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

export interface CsvImportError {
  line: number;
  message: string;
}

export interface CsvImportResult {
  validSales: Sale[];
  errors: CsvImportError[];
}

export function parseSalesCsv(
  rawText: string,
  customers: Customer[],
  today: string
): CsvImportResult {
  const cleaned = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = cleaned.split("\n");

  const customerByName = new Map<string, Customer>();
  customers.forEach((c) => customerByName.set(c.name.trim(), c));

  const validSales: Sale[] = [];
  const errors: CsvImportError[] = [];
  const baseTimestamp = Date.now();

  lines.forEach((rawLine, index) => {
    const lineNumber = index + 1;
    if (rawLine.trim() === "") return;

    const cols = parseCsvRow(rawLine);
    if (!cols) {
      errors.push({ line: lineNumber, message: "CSVの引用符（\"）の形式が不正です" });
      return;
    }

    // Skip header row if present on line 1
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

    if (cols.length !== 5) {
      errors.push({
        line: lineNumber,
        message: `列数が不正です（5列必要ですが ${cols.length}列です）`,
      });
      return;
    }

    const [rawDate, rawCustomer, rawDesc, rawAmount, rawStatus] = cols.map((v) =>
      v.trim()
    );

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

    if (rowErrors.length > 0) {
      errors.push({ line: lineNumber, message: rowErrors.join(" / ") });
      return;
    }

    const matchedCustomer = customerByName.get(rawCustomer);
    validSales.push({
      id: `sale-${baseTimestamp}-${lineNumber}`,
      date: rawDate,
      customerId: matchedCustomer?.id ?? "",
      customerName: matchedCustomer?.name ?? rawCustomer,
      description: rawDesc,
      amount: parsedAmount,
      status: mappedStatus,
      ...(mappedStatus !== "unbilled" ? { billedDate: today } : {}),
    });
  });

  return { validSales, errors };
}
