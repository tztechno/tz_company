"use client";

import { useRef, useState } from "react";
import type { CsvImportError } from "@/lib/csvCodec";

interface CsvToolbarProps {
  onExport: () => void;
  onReplaceText: (text: string) => { count: number; errors: CsvImportError[] };
  disabled?: boolean;
  exportLabel?: string;
  replaceLabel?: string;
}

export function CsvToolbar({
  onExport,
  onReplaceText,
  disabled = false,
  exportLabel = "CSV書き出し",
  replaceLabel = "CSV差し替え",
}: CsvToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{
    count: number;
    errors: CsvImportError[];
  } | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    const result = onReplaceText(text);
    setFeedback(result);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={onExport}
          disabled={disabled}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          {exportLabel}
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          {replaceLabel}
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border p-3 text-sm space-y-1.5 ${
            feedback.errors.length > 0
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="font-medium">
              {feedback.count} 件のデータに差し替えました
              {feedback.errors.length > 0 &&
                `（エラー ${feedback.errors.length} 件はスキップしました）`}
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded border border-current px-2 py-0.5 text-xs hover:opacity-80"
            >
              閉じる
            </button>
          </div>
          {feedback.errors.length > 0 && (
            <ul className="list-disc pl-5 space-y-0.5 text-red-700">
              {feedback.errors.map((err, idx) => (
                <li key={`${err.line}-${idx}`}>
                  <span className="font-bold">{err.line}行目:</span> {err.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
