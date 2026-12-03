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

## データ保存について

データはブラウザの `localStorage` に保存されます。初回起動時に架空の会社（顧客5件、売上・経費は直近3か月分など）のサンプルデータが自動で投入されます。
