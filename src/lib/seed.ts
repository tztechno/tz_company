import type { Customer, Employee, Expense, Invoice, Sale, SaleStatus } from "@/types/company";

function formatDate(year: number, monthIndex: number, day: number): string {
  const d = new Date(year, monthIndex, day);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function getRecentMonths(baseDate: Date): Array<{ year: number; monthIndex: number }> {
  const result: Array<{ year: number; monthIndex: number }> = [];
  for (let offset = 2; offset >= 0; offset--) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - offset, 1);
    result.push({ year: d.getFullYear(), monthIndex: d.getMonth() });
  }
  return result;
}

export function createSampleCustomers(baseDate = new Date()): Customer[] {
  const created = formatDate(baseDate.getFullYear(), baseDate.getMonth() - 3, 1);
  return [
    {
      id: "cust-1",
      name: "株式会社青空テック",
      contactName: "佐藤 健太",
      email: "sato@aozora-tech.example.jp",
      phone: "03-1111-2222",
      address: "東京都渋谷区神南1-1-1",
      notes: "Webシステム保守契約中",
      createdAt: created,
    },
    {
      id: "cust-2",
      name: "合同会社みどり商事",
      contactName: "鈴木 美咲",
      email: "suzuki@midori-shoji.example.jp",
      phone: "03-2222-3333",
      address: "東京都新宿区西新宿2-2-2",
      notes: "定例ミーティング毎月第2週",
      createdAt: created,
    },
    {
      id: "cust-3",
      name: "株式会社さくらソリューションズ",
      contactName: "高橋 大輔",
      email: "takahashi@sakura-sol.example.jp",
      phone: "06-3333-4444",
      address: "大阪府大阪市北区梅田3-3-3",
      notes: "関西エリア主要取引先",
      createdAt: created,
    },
    {
      id: "cust-4",
      name: "有限会社やまびこ製作所",
      contactName: "田中 陽子",
      email: "tanaka@yamabiko-mfg.example.jp",
      phone: "052-444-5555",
      address: "愛知県名古屋市中区栄4-4-4",
      notes: "",
      createdAt: created,
    },
    {
      id: "cust-5",
      name: "株式会社ひかりデザイン",
      contactName: "伊藤 翔太",
      email: "ito@hikari-design.example.jp",
      phone: "092-555-6666",
      address: "福岡県福岡市中央区天神5-5-5",
      notes: "デザイン案件パートナー",
      createdAt: created,
    },
  ];
}

export function createSampleSales(customers: Customer[], baseDate = new Date()): Sale[] {
  const months = getRecentMonths(baseDate);
  const templates = [
    { customerIdx: 0, day: 5, description: "Webシステム保守運用", amount: 450000 },
    { customerIdx: 1, day: 12, description: "業務効率化コンサルティング", amount: 320000 },
    { customerIdx: 2, day: 18, description: "クラウド基盤構築支援", amount: 680000 },
    { customerIdx: 3, day: 22, description: "受発注管理ツール開発", amount: 540000 },
    { customerIdx: 4, day: 26, description: "コーポレートサイト改修", amount: 280000 },
  ];

  const sales: Sale[] = [];
  let seq = 1;
  months.forEach(({ year, monthIndex }, mIdx) => {
    templates.forEach((tpl, tIdx) => {
      // Vary amounts slightly by month so 3-month data looks realistic
      if ((mIdx + tIdx) % 4 === 3) return;
      const customer = customers[tpl.customerIdx];
      const status: SaleStatus =
        mIdx === 0 ? "paid" : mIdx === 1 ? "billed" : tIdx % 2 === 0 ? "billed" : "unbilled";
      const saleDate = formatDate(year, monthIndex, tpl.day);
      sales.push({
        id: `sale-${seq++}`,
        date: saleDate,
        customerId: customer.id,
        customerName: customer.name,
        description: tpl.description,
        amount: tpl.amount + mIdx * 20000,
        status,
        ...(status !== "unbilled"
          ? { billedDate: mIdx === 2 ? formatDate(year, monthIndex, 1) : saleDate }
          : {}),
      });
    });
  });

  return sales;
}

export function createSampleExpenses(baseDate = new Date()): Expense[] {
  const months = getRecentMonths(baseDate);
  const templates = [
    { day: 1, category: "家賃", description: "オフィス賃料", amount: 240000, payer: "会社" },
    { day: 10, category: "人件費", description: "業務委託・開発サポート", amount: 180000, payer: "会社" },
    { day: 15, category: "仕入", description: "クラウドサーバー・SaaS利用料", amount: 65000, payer: "中村 花子" },
    { day: 20, category: "交通費", description: "顧客訪問・出張費", amount: 32000, payer: "小林 誠" },
    { day: 25, category: "広告", description: "Web広告出稿費", amount: 50000, payer: "山田 太郎" },
    { day: 28, category: "その他", description: "事務用品・書籍購入", amount: 18000, payer: "山田 太郎" },
  ];

  const expenses: Expense[] = [];
  let seq = 1;
  months.forEach(({ year, monthIndex }, mIdx) => {
    templates.forEach((tpl, tIdx) => {
      expenses.push({
        id: `exp-${seq++}`,
        date: formatDate(year, monthIndex, tpl.day),
        category: tpl.category,
        description: tpl.description,
        amount: tpl.amount + (tIdx >= 2 ? mIdx * 5000 : 0),
        payer: tpl.payer,
      });
    });
  });

  return expenses;
}

export function createSampleInvoices(customers: Customer[], baseDate = new Date()): Invoice[] {
  const months = getRecentMonths(baseDate);
  const prevMonth = months[1];
  const currMonth = months[2];

  return [
    {
      id: "inv-1",
      invoiceNumber: "INV-2026-001",
      customerId: customers[0].id,
      customerName: customers[0].name,
      issueDate: formatDate(prevMonth.year, prevMonth.monthIndex, 28),
      dueDate: formatDate(currMonth.year, currMonth.monthIndex, 28),
      amount: 470000,
      status: "paid",
    },
    {
      id: "inv-2",
      invoiceNumber: "INV-2026-002",
      customerId: customers[2].id,
      customerName: customers[2].name,
      issueDate: formatDate(currMonth.year, currMonth.monthIndex, 1),
      dueDate: formatDate(currMonth.year, currMonth.monthIndex + 1, 1),
      amount: 720000,
      status: "sent",
    },
  ];
}

export function createSampleEmployees(baseDate = new Date()): Employee[] {
  const y = baseDate.getFullYear();
  return [
    {
      id: "emp-1",
      name: "山田 太郎",
      department: "経営企画",
      role: "代表取締役",
      email: "yamada@tz-company.example.jp",
      joinedAt: `${y - 4}-04-01`,
    },
    {
      id: "emp-2",
      name: "中村 花子",
      department: "開発部",
      role: "リードエンジニア",
      email: "nakamura@tz-company.example.jp",
      joinedAt: `${y - 2}-07-01`,
    },
    {
      id: "emp-3",
      name: "小林 誠",
      department: "営業部",
      role: "アカウントマネージャー",
      email: "kobayashi@tz-company.example.jp",
      joinedAt: `${y - 1}-10-01`,
    },
  ];
}
