# tz company

Next.js (App Router) + TypeScript で構築された会社経営管理アプリです。

## 起動方法

```bash
npm install
npm run dev
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開いてください。

## ビルド

```bash
npm run build
```

## データ管理について（CSV ファイルベース）

本アプリは `localStorage` やサーバー DB を使わず、`public/data/` 配下の CSV ファイルをデータソースとして動作します。

- `public/data/customers.csv`: 顧客データ
- `public/data/sales.csv`: 売上・請求ステータスデータ
- `public/data/expenses.csv`: 経費データ
- `public/data/employees.csv`: 社員名簿データ
- `public/data/budgets.csv`: 月別予算データ

### データの更新方法
- 各画面の **「CSV書き出し」** で現在のデータを CSV として保存できます。
- 編集した CSV を **「CSV差し替え」** からアップロードするか、`public/data/*.csv` ファイルを入れ替えることでデータを更新できます。
